# India launch, weeks 1 and 2: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Turn the web app into an installable Android app built automatically on GitHub, fix the audit findings, and make food logging work for Indian food and Indian nutrient targets.

**Architecture:** Capacitor 8 wraps the existing Vite build; a small `src/native.ts` hides platform differences (haptics, back button, service worker, analytics). Indian recipes from INDB are merged into `public/foods.json` by `scripts/build_foods.py` as a new source `i`, with diet tags derived from each recipe's ingredients. Search expands synonyms instead of replacing words so Indian and English names both match.

**Tech Stack:** Vite 8, TypeScript 5.9, Vitest 5, Capacitor 8.6 (`@capacitor/core`, `android`, `app`, `haptics`, `splash-screen`), Python 3 with openpyxl for data builds, GitHub Actions (JDK 21, Android SDK 36).

**Spec:** `docs/superpowers/specs/2026-11-24-india-launch-design.md`

## Global Constraints

- Android `targetSdkVersion` 36, `minSdkVersion` 24 (Capacitor 8 defaults).
- WebView origin stays Capacitor's default `https://localhost`. Never set `server.hostname` or `server.url` in `capacitor.config.ts`.
- Application id `com.cutto90.app` until the name is chosen; it may change only before the first Play upload.
- No service worker and no Vercel Analytics inside the Android app.
- Data sources keep attribution: USDA (public domain), INDB (Vijayakumar et al. 2024, CC BY article; data used with attribution pending permission), Open Food Facts (ODbL).
- ICMR-NIN 2020 RDA adult values: calcium 1000 mg (women 50+: 1200), magnesium M 440 / F 370 mg, iron M 19 / F 29 mg, zinc M 17 / F 13 mg, thiamine M 1.8 / F 1.7 mg, riboflavin M 2.5 / F 2.4 mg, niacin M 18 / F 14 mg, B6 M 2.4 / F 1.9 mg, folate M 300 / F 220 µg, B12 2.2 µg, vitamin C M 80 / F 65 mg, vitamin A M 1000 / F 840 µg, vitamin D 15 µg (600 IU), phosphorus equal to calcium. Nutrients without an ICMR-NIN value keep the current app values.
- Calorie floor: men 1500 kcal, women 1200 kcal, enforced for custom targets too.
- Copy: plain English, no em dashes.

## Review Focus

1. A query in Hindi-English like "dahi", "toor dal", "moong", "chole" must return relevant foods, not nothing. Pinned in Task 5.
2. Pressing the Android back button with the food sheet open closes the sheet instead of leaving the app. Pinned in Task 2 (handler unit test).
3. Storage failure (private mode, full disk) must warn the user once instead of silently losing logs. Pinned in Task 1.
4. A recipe with no serving size still offers a sensible default amount (100 g). Pinned in Task 6.
5. A user's existing data (profile without diet type, old shop list in dollars) loads without errors after the update. Pinned in Task 8 (migrate test).

---

### Task 1: Audit fixes and dependency updates

**Files:** Modify `src/nutrients.ts`, `src/views/settings.ts`, `src/state.ts`, `src/app.ts`, `src/main.ts`, `package.json`. Test `tests/core.test.ts`.

**Interfaces:**
- Produces: `checkCustomTargets(t: {kcal:number|null; protein:number|null; carbs:number|null; fat:number|null; fibre:number|null}, sex: Sex): string | null` in `nutrients.ts` (null means valid). `kcalFloor(sex: Sex): number`.
- Produces: `writeState(s: State): Promise<boolean>` (false when both IndexedDB and localStorage failed).

- [x] Test `custom targets respect the calorie floor`: `checkCustomTargets({kcal:1000,...}, 'm')` returns a string containing `1500`; `{kcal:1500,...}` with sane macros returns `null`; female floor is `1200`.
- [x] Implement; settings form uses it.
- [x] `save()` shows a one-time toast "Could not save on this device. Download a backup from Settings." when `writeState` resolves false.
- [x] Global `error` and `unhandledrejection` listeners keep the last 20 errors in memory (`recentErrors()` exported from `app.ts`) and show one toast per session.
- [x] Upgrade `vite` to ^8, `vitest` to ^5; `npm audit` reports 0 vulnerabilities; tests and build pass.
- [x] Commit.

### Task 2: Native platform layer

**Files:** Create `src/native.ts`. Modify `src/main.ts`, `src/analytics.ts`, `src/app.ts`. Test `tests/native.test.ts`.

**Interfaces:**
- Produces: `isNative(): boolean`; `haptic(kind: 'tap'|'press'|'success'|'warning'): void` (no-op when unsupported or turned off); `backAction(s: {sheetOpen: boolean; tab: string}): 'closed-sheet'|'today'|'exit'` (pure decision: close the sheet, else go to Today from another tab, else leave the app); `initNative(): Promise<void>`.
- Consumes: `sheet`, `closeSheet` from `app.ts`.

- [x] Test: `backAction({sheetOpen:true, tab:'meals'})` is `'closed-sheet'`; `{sheetOpen:false, tab:'meals'}` is `'today'`; `{sheetOpen:false, tab:'today'}` is `'exit'`. `haptic('tap')` does not throw in Node.
- [x] Implement with `@capacitor/app` backButton, `@capacitor/haptics` (fallback `navigator.vibrate`), `@capacitor/splash-screen` hide after first render.
- [x] `main.ts`: register the service worker only when `!isNative()`; `analytics.ts`: disabled when `isNative()`.
- [x] Haptics on: tick a set (`tap`), log food (`press`), protein target reached (`success`), delete entry (`warning`). Settings toggle `prefs.haptics` (default true).
- [x] Commit.

### Task 3: Android project and automatic builds

**Files:** Create `capacitor.config.ts`, `android/` (generated, committed), `.github/workflows/android.yml`. Modify `.gitignore`, `src/styles.css`, `index.html`, `README.md`.

- [x] `npx cap add android`; `AndroidManifest.xml` gets `android.permission.CAMERA` and `<uses-feature android:name="android.hardware.camera" android:required="false"/>`.
- [x] `capacitor.config.ts`: the first `appId` and `appName`, `webDir 'dist'`, `plugins.SystemBars.insetsHandling 'css'`, splash `launchAutoHide:false`.
- [x] CSS: header and bottom areas pad with `var(--safe-area-inset-top, env(safe-area-inset-top, 0px))` and the bottom equivalent; `viewport-fit=cover` in `index.html`.
- [x] Workflow `android.yml` on push and PR: Node 22, JDK 21, `npm ci`, `npm run build`, `npx cap sync android`, `./gradlew assembleDebug`, upload `app-debug.apk` as an artifact. Release AAB job runs only when secret `ANDROID_KEYSTORE_BASE64` exists.
- [x] Verify: the workflow run is green and the APK targets API 36 (checked with aapt2). Local Gradle builds are blocked by Maven Central rate limits through this workspace's proxy, so GitHub Actions is the build of record.
- [x] Commit.

### Task 4: Technique videos inside the app

**Files:** Create `public/yt.html`. Modify `src/views/train.ts`, `vercel.json`. Test `tests/native.test.ts`.

**Interfaces:** Produces `videoSrc(id: string, native: boolean, relayOrigin: string): string`.

- [x] Test: web returns `https://www.youtube-nocookie.com/embed/<id>?autoplay=1&playsinline=1&rel=0`; native returns `<relayOrigin>/yt.html?v=<id>`; ids with characters outside `[A-Za-z0-9_-]` return `''`.
- [x] `yt.html` validates `v` with the same pattern and embeds the player with `referrerpolicy="strict-origin-when-cross-origin"`; `vercel.json` serves `/yt.html` with `frame-ancestors *`.
- [x] Iframe gets `referrerpolicy="strict-origin-when-cross-origin"`. Relay origin from `VITE_RELAY_ORIGIN`, default `https://calsandreps.vercel.app`.
- [x] Commit.

### Task 5: Synonyms that expand instead of replace

**Files:** Modify `src/foods.ts`. Test `tests/core.test.ts`.

**Interfaces:** `tokens(q: string): string[][]` (each query word becomes its alternatives, stemmed). `search` matches a word if any alternative matches and scores the best one.

- [x] Tests: `search('dahi')` includes an INDB dish with "Dahi" in its name and a USDA yogurt in the top 10; `search('moong')` includes a mung bean food; `search('toor dal')` returns at least one result; `search('chole')` returns at least one result; existing ranking tests still pass.
- [x] `SYN` values become arrays; add moong→mung, toor/arhar/tuvar→pigeon peas, masoor→lentils, urad→black gram, jowar→sorghum, bajra→millet, ragi→finger millet, sooji/suji/rava→semolina, chole/chana/channa→chickpea, kurma→korma, anda→egg, murgh/murg→chicken, machli/macchi→fish, gosht→mutton.
- [x] Commit.

### Task 6: Indian recipes from INDB

**Files:** Modify `scripts/build_foods.py`, `src/foods.ts`, `src/views/food.ts`, `src/views/settings.ts`, `README.md`, `public/foods.json`. Create `scripts/fetch_indb.sh`. Test `tests/core.test.ts`.

**Interfaces:** `Food.src` gains `'i'` (label "Indian recipe (INDB)"); `Food.diet?: 'v'|'e'|'n'` and `Food.jain?: boolean`. Raw row becomes `[id, name, src, v, portions, tags?]` where `tags` is a string like `"v"`, `"vj"`, `"e"`, `"n"`.

- [x] `build_foods.py` takes an optional third input (INDB directory). Map columns: kcal←energy_kcal, protein←protein_g, carbs←carb_g, fat←fat_g, satfat←sfa_mg/1000, fibre←fibre_g, sodium, potassium, calcium, iron, magnesium, zinc, phosphorus, selenium←selenium_ug, vitA←vita_ug, vitC←vitc_mg, vitD←vitd2_ug+vitd3_ug, vitE←vite_mg, vitK←vitk1_ug+vitk2_ug, thiamin←vitb1_mg, riboflavin←vitb2_mg, niacin←vitb3_mg, vitB6←vitb6_mg, folate←folate_ug, cholesterol←cholesterol_mg; sugar, vitB12, epa, dha are null.
- [x] Portion: `"1 <servings_unit>"` with grams = unit_serving_energy_kcal / energy_kcal × 100, rounded; omitted when either is missing (default amount then 100 g).
- [x] Diet tag from `recipes.xlsx` ingredients: `n` if any ingredient is meat, poultry, fish or seafood; else `e` if egg; else `v`. `jain` true for `v` recipes with no onion, garlic, potato, carrot, radish, beetroot, ginger (fresh), sweet potato, yam or colocasia.
- [x] Source bonus `i: 8`. Staples add "Chapati/Roti", "Plain dosa", "Idli", "Poha", "Plain khitchdi (Plain khichri/khichdi)".
- [x] Tests: DB has ≥ 13,000 foods; `search('roti')[0].name` is `Chapati/Roti` with portion `1 roti`; `Chicken sandwich` diet `n`; `Egg sandwich (Ande ka sandwich)` diet `e`; `Plain dosa` diet `v`; `Potato parantha/paratha (Aloo ka parantha/paratha)` not Jain; a recipe without a serving defaults to 100 g.
- [x] Credits in About and README name INDB and its authors.
- [x] Commit.

### Task 7: Indian nutrient targets

**Files:** Modify `src/nutrients.ts`, `src/views/today.ts` (info text). Test `tests/core.test.ts`.

- [x] Tests: men 30: iron 19, zinc 17, calcium 1000, vitD 15, folate 300; women 30: iron 29, vitC 65; women 55: calcium 1200.
- [x] Implement with the Global Constraints values; info text names "ICMR-NIN 2020".
- [x] Commit.

### Task 8: Rupees, Indian dates and diet type

**Files:** Modify `src/util.ts`, `src/views/shop.ts`, `src/views/train.ts`, `src/views/today.ts`, `src/nutrients.ts` (Profile), `src/state.ts`, `src/views/settings.ts`. Test `tests/core.test.ts`.

**Interfaces:** `Profile.diet: 'veg'|'egg'|'nonveg'|'jain'` (missing in old saves; treated as `'nonveg'`). `money(n)` formats `₹1,234` with Indian digit grouping. `State.prefs.currency: 'INR'|'AUD'` (old saves with items keep `'AUD'`; new users `'INR'`).

- [x] Tests: `money(123456)` is `₹1,23,456`; `migrate` of a v2 save without `diet` or `currency` loads with `currency 'AUD'` and leaves the shop items unchanged; a fresh state has `currency 'INR'` and an empty shop list.
- [x] Onboarding and Settings get a four-way diet choice; times and dates use `en-IN`.
- [x] Commit.

### Task 9 (next session): Indian meal plans and plan-based shopping list

Seven-day plans per diet type built from INDB and USDA foods, scaled by `target kcal / plan kcal` through the existing `logPlanMeal(..., factor)`; weekly shopping quantities derived from the chosen plan, prices entered by the user in rupees.
