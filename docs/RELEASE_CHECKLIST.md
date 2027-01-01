# Google Play release checklist (India, first release)

Last checked against Google Play's help pages on 25 November 2026. Rules change; re-check anything marked with a date before relying on it.

Who does what: **Owner** = Shivam (accounts, money, decisions, sending things as himself). **Claude** = code, GitHub, drafts and checks. **Factory** = feature work in pull requests.

The longest wait is the closed test: 12 testers opted in for 14 days in a row, then Google's review. So the plan is to get a Play-signed build into a closed test as early as possible, and keep improving the app while that clock runs.

## 1. Decisions (Owner)

- [x] Public app name: **Cals and Reps**, "Daily AI calories and workouts tracker" (owner, 9 December 2026). It is in `src/brand.ts`, the Android strings, the manifest and the listing.
- [x] Final application id: **`com.calsandreps.app`** (decided 10 December 2026). It can never change after the first upload.
- [ ] Play Console account type: **personal** (needs the 12 tester, 14 day closed test) or **organisation** (needs a D-U-N-S number; no tester rule).
- [ ] Support email address shown on the store listing.
- [ ] Hosting plan for the privacy policy and video relay page. Vercel's free Hobby plan is for non-commercial use only; fine while the app is free, but move to Vercel Pro or another host before charging.

## 2. Accounts (Owner)

- [ ] Create the Google Play developer account (US$25 once) and finish identity verification.
- [ ] Register the app's package name in Play Console. Google now requires Play apps to be registered there under Android developer verification (announced June 2026).
- [ ] Payments profile, only needed later for the paid tier.

## 2b. Switching Google sign-in on (in this order)

- [x] (Done 25 December 2026) Apply the waiting migrations to the live database, in filename order (`supabase/README.md`). (Owner says yes, Claude applies)
- [x] (Done 26 December 2026) In Supabase Auth, switch Google on, switch sign-up by email off, and allow the addresses `https://calsandreps.vercel.app/` and `https://calsandreps.vercel.app/delete-account.html` as redirects; without the second, the page for deleting an account sends people to the app instead. (Owner; Claude checked it from outside: Google is the only way in, both addresses are kept, any other goes to the website)
- [ ] Supabase Pro. **It matters more since Google is the only way in** (28 December 2026): while the server is paused, down or blocked, nobody new can start; who is in goes on without it. India’s networks blocked `supabase.co` from 24 February to 3 March 2026. An address of our own in front of it (a custom domain, part of Pro) gets around a block of that name. The app, the policy and the deletion page all say that backups are gone within 7 days, which is how long Pro keeps them. Check how long it keeps logs too: the policy says “a short time”. (Owner)
- [ ] Read the policy with accounts: `node scripts/privacy.mjs --accounts`. (Owner, and a lawyer if possible: India’s data protection rules on notice and consent apply from about May 2027, and also ask for the notice in Indian languages on request)
- [x] (Done 26 December 2026) A contact email in `docs/privacy-policy.md`. (Owner chose it)
- [x] (Done 26 December 2026) Set `GOOGLE_WEB_CLIENT_ID`, change the date in `docs/privacy-policy.md`, run `npm run privacy`. A test fails until the published policy is the one with accounts. (Claude)
- [x] (Done 27 December 2026) `https://calsandreps.vercel.app/` stands under Authorized redirect URIs of the web client in Google Cloud, and `DIRECT_IS_SET_UP` in `src/config.ts` is on: the website goes straight to Google. Whether it is still there can be seen without signing in: the address that `toGoogle()` builds leads to the accounts, not to `redirect_uri_mismatch`.
- [x] (Done 27 December 2026) `20261227000000_handover.sql` is on the live database: the app on an iPhone’s Home Screen signs in by itself. Not tried on a real iPhone.
- [x] (Done by the owner 28 December 2026; still to be seen: a friend signing in) In Google Cloud, Google Auth Platform, Audience: the publishing status has to be **In production** (button “Publish app”). While it is “Testing”, Google lets only the listed test users in, and a friend with the test app is back at the start page after choosing an account (28 December 2026: on that day no request of theirs had reached the sign-in server). (Owner; it cannot be seen from outside)
- [ ] Sign in once with the test app on a real phone, which nobody but Google can check. “Google doesn’t know this version of the app yet” means that the key it was signed with has no Android client in the Google project, or not for long. The test app and the website are in it since 26 December 2026. (Owner)
- [ ] Before the first build goes to Google Play: two more Android clients in Google Cloud, one with the SHA-1 of the upload key and one with that of Play App Signing (Play Console, App integrity). Without them nobody who installs from the store can sign in. (Owner, Claude gives the numbers)
- [ ] An own web address (like calsandreps.com), then Google’s brand verification. Until then Google’s page says “to continue to yqgvnqeexiytedrwjkzw.supabase.co” in place of the app’s name. (Owner)
- [ ] The two-phone test of the sign-in design, section 12, plus: delete the account on the web page while a phone is still signed in, and see that phone sign itself out and say so. (Owner)
- [ ] Send the data safety answers for sign-in with that build (`docs/STORE_LISTING.md`). (Owner)

## 3. Build and signing

- [x] Targets Android 16 (API level 36). Required for new apps from 31 August 2026. (`android/variables.gradle`)
- [x] Application id changed to `com.calsandreps.app` in `capacitor.config.ts`, `android/app/build.gradle` and the Java package (`android/app/src/main/java/com/calsandreps/app/`). (Claude)
- [ ] Create the upload key on your own PC and add the four GitHub secrets, following `docs/ANDROID.md`. (Owner)
- [ ] Confirm the next push to `main` produces the signed `cals-and-reps-release-aab` artifact. (Claude) The bundle itself is built on every push already, until then with a key made on the spot and thrown away (first on 26 December 2026), so a fault in it shows early.
- [x] The code of the store build is optimised (R8), as Google asks of large apps from 15 February 2027. (Claude, 1 January 2027)
- [ ] Before the upload: the device check with “build: optimised” is green, and sign-in, Health Connect, reminders and the widget work in that build on a real phone. (Claude, Owner)
- [ ] Use Play App Signing (the default for new apps).
- [ ] Raise `versionCode` by one for every upload; keep `versionName` in step with `package.json`. (Claude)
- [ ] After the first upload, check Play Console's app bundle explorer and pre-launch report for warnings (for example 16 KB memory page support). (Owner shares, Claude fixes)
- [ ] Confirm the release build has WebView debugging off (Capacitor turns it off for non-debug builds) and no test data. (Claude)

## 4. Store listing (Claude drafts, Owner submits)

- [ ] App name (up to 30 characters), short description (up to 80), full description (up to 4,000). No medical claims.
- [ ] App icon 512 x 512 (`public/icons/icon-512.png` is the old blue one, which no longer looks like the app). A new icon and the rest of the branding are for later (owner, 28 December 2026), with the logo in Google’s sign-in: that needs an own web address first.
- [x] Feature graphic 1024 x 500: `docs/store/feature-graphic.jpg` (31 December 2026, made by `scripts/store-art.mjs`).
- [x] Seven phone pictures with captions, 1080 x 1920: `docs/store/` (31 December 2026; run `scripts/screenshots.mjs --india` and `scripts/store-art.mjs` again after any visible design change).
- [ ] Category: Health and Fitness. Countries: India only. Price: free.
- [ ] Privacy policy URL (today: `https://calsandreps.vercel.app/privacy.html`).

## 5. App content declarations (Claude drafts the answers, Owner submits)

- [ ] **Privacy policy** in the listing and inside the app (in the app already, under Settings).
- [ ] **Data safety form**. Who signs in has a copy of their log in an account (`docs/superpowers/specs/2026-11-25-sign-in-and-sync-design.md`, section 11); barcode numbers go to Open Food Facts and videos load from YouTube. Error reports (Sentry, off unless turned on) mean declaring **Crash logs**, **Diagnostics** and **App interactions**: collected, not shared, optional, purpose Analytics. Every answer is in `docs/STORE_LISTING.md`.
- [x] In Sentry, **Prevent storing of IP addresses** is on (Project settings, Security and privacy), and the token for readable reports is in Vercel and in GitHub as `SENTRY_AUTH_TOKEN` (owner, 25 December 2026).
- [ ] In Sentry, accept the Data Processing Addendum (Organization settings, Legal and compliance): it makes Sentry a company that works for you, which the answer “not shared” rests on.
- [ ] **Account deletion questions**. The web link is `https://calsandreps.vercel.app/delete-account.html`; the answers are in `docs/STORE_LISTING.md`.
- [ ] **Health apps declaration**. Every app must complete it. Select "Nutrition and weight management" and "Activity and fitness". The app reads five kinds of data from Health Connect, so also answer the Health Connect questions, read only for each. **Steps**: shows the daily count against the user's goal. **Weight**: fills in weigh-ins on days the user logged none, for the weight trend. **Exercise**: lists walks, runs and sports recorded by a watch or another app among the user's workouts. **Distance** and **Active calories burned**: shown with each of those workouts. No writing, no reading in the background, nothing older than 30 days.
- [ ] **Content rating** questionnaire.
- [ ] **Target audience**: 18 and over (onboarding already blocks under-18s).
- [ ] Ads: none. App access: **all of the app needs a sign-in** (Google only, since 28 December 2026), so Google’s reviewers need a way in: make a Google account only for them, without 2-step verification, sign in with it once in the app, and put its address and password into the App access form, with the words “Continue with Google, then this account”. (Owner; the password goes into the form and nowhere else)
- [ ] Keep the "not medical advice" wording already in the app (Settings and Explore) and add a line to the full description.

## 6. Real-phone tests (Owner runs, Claude fixes)

Use at least two phones: your S23 and a low-end Android phone (2 to 3 GB of RAM, Android 9 to 11 if possible). Install from the Play internal or closed test track, not from a debug APK, because a debug APK and the Play build have different signatures and cannot update each other.

First run
- [ ] Fresh install, onboarding for each diet (veg, veg + egg, non-veg, Jain), and the calorie floor (a small woman's target never goes below 1,200 kcal).
- [ ] Settings, Your data, Save backup opens the share sheet; save it to Drive or Files and check the file opens. Restore it on a second phone.
- [ ] Settings, Your data, Export food log: share it to Google Sheets or Excel and check the rows.

Logging
- [ ] Search "dal", "roti", "paneer", "poha", "chai": sensible Indian results first.
- [ ] Barcode scan of an Indian packet (camera permission prompt, then the product).
- [ ] Log calories only, then Micronutrients shows "maybe more" for what is not known.
- [ ] Meals, Explore: log a dish with its +, open another, change its grams and log it. Today shows both.
- [ ] Edit an entry's grams; delete an entry.
- [ ] Home recipe: build a dal from 3 or 4 ingredients with a cooked weight, save it, log a serving, then find it again in search.

Plans and training
- [ ] Meals, Explore for each way of eating at a low (1,200) and high (2,600) kcal target: the plates and the amounts look like real food.
- [ ] A technique video plays (it loads through the website's relay page).
- [ ] Start and finish a workout; rest timer; haptics on and off.
- [ ] Finish summary after a workout shows a personal best when you beat a lift (try one more rep than last time).
- [ ] "Your week" (the weekly check-in) on Progress after a week of use; tap a suggested target and check Settings shows custom targets.

Reminders
- [ ] Turn on each reminder in Settings, App and reminders: Android 13+ asks for notification permission once; refusing leaves the switch off with a message.
- [ ] Set a reminder 2 minutes ahead, close the app: it arrives (Android may delay it a few minutes, which is fine) and tapping it opens the right screen.
- [ ] Weigh in, then set the weigh-in reminder for later today and close the app: no reminder today, one tomorrow.
- [ ] Restart the phone: reminders still arrive.

Phone behaviour
- [ ] Back button: closes a sheet, then goes one step back inside Meals (from a search or a list of dishes), then to Today, then exits.
- [ ] Airplane mode for a whole day of logging; everything still works.
- [ ] Kill the app and reopen; restart the phone; data is all there.
- [ ] Largest system font size and display size: no cut-off buttons.
- [ ] Notch and gesture bar: nothing hidden behind them (Android 15 and later draw edge to edge).
- [ ] Low-end phone: app opens in under 3 seconds and search feels instant.
- [ ] **Update test** (the Android check does it with a debug build since 27 December 2026; the store’s own update is still to be seen): install version N from the test track, log data, then update to N+1 from the track. All data must survive. Repeat before every release.

The website on an iPhone (not part of the Play release)
- [ ] Open the website in Safari, add it to the Home Screen, open it from its icon and fill in the welcome there.
- [ ] Signed in, log a meal by text, by the camera and by a photo from the library.
- [ ] The +, Scan barcode: a packet is read from a hand's length away, in Safari and from the Home Screen, on a Pro iPhone too (its main camera sees nothing sharp from near). The light of the camera goes out when the sheet is closed.
- [ ] Settings, Your data, Save backup opens the share sheet; Save to Files; delete the app from the Home Screen, add it again and restore the backup on the welcome.
- [ ] A button goes down a little under the finger, the keyboard does not cover the search box, and the date and time in Edit food stay inside their boxes.
- [ ] With the app open, switch the phone to dark mode and back: nothing changes, the app has one look.
- [ ] Airplane mode: the app still opens from its icon.

## 7. Closed test (Owner, with Claude's help)

- [ ] Recruit 15 to 20 testers (Google needs at least 12 opted in for 14 days in a row; spares cover drop-outs). Family, friends, gym mates, colleagues.
- [ ] Create a closed testing track, upload the signed bundle, add testers by email list or Google Group, share the opt-in link.
- [ ] Ask testers to actually use the app every few days and send feedback; Google asks about your testing when you apply for production.
- [ ] Watch Play Console's crash and ANR reports and the Sentry project `tejesh-25/cals-and-reps` during the test.
- [ ] After 14 full days with 12 or more opted in, apply for production access and answer the questions.

## 8. Production

- [ ] Staged rollout in India (for example 20%, then 50%, then 100% over a week).
- [ ] Watch crashes, reviews and support email daily for the first two weeks.

## Launch blockers as of 25 November 2026

| Blocker | Status | Who |
|---|---|---|
| INDB, the 956 Indian dishes | Not a blocker any more: the paper is CC BY 4.0 and names the private sector as a user. The credit in Settings, About stays. The letter in `docs/PLAY_STORE.md` is a courtesy | Owner sends when there is time |
| App name and application id | Decided: Cals and Reps, `com.calsandreps.app` | Done |
| Play Console account | Not created | Owner |
| Upload key and GitHub secrets | Not created | Owner |
| Testers | Not recruited | Owner |
| Sign-in and sync | Live since 26 December 2026; not yet tried on a real phone | Owner tries it |
| Privacy policy and Data safety for sign-in | Policy live, form not sent | Owner reads and sends, a lawyer if possible |

## Roadmap change (25 November 2026)

Decided by the owner: **AI food logging and the ₹30 a month paid tier move to after the first launch.** The first release is free and works offline once somebody is signed in with Google, which is the only way in since 28 December 2026, with backup and sync. Australia stays a future market; its prices, shopping list and meal plan were taken out on 27 December 2026 and are in the branch history (before `7ba0e80`).
