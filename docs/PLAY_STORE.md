# Publishing Cals and Reps on Google Play

> **Update, 24 November 2026:** the app now ships as a Capacitor Android app, not a Trusted Web Activity. Ignore the Bubblewrap and Digital Asset Links steps below; see `docs/ANDROID.md` for building and signing. The Play Console sections (Health apps declaration, Data safety, testers, release) still apply.

Cals and Reps is a Progressive Web App. The quickest way onto Google Play is a **Trusted Web Activity (TWA)**: a small Android wrapper that opens the hosted app full screen in Chrome, with no browser bar. Updates ship by deploying the website; you only rebuild the Android package when the wrapper itself changes.

Rules below were checked in November 2026. Play policies change, so re-read the linked Play Console pages before each step.

## 1. Host the app over HTTPS at the root of a domain

The TWA verifies ownership through `https://YOUR-DOMAIN/.well-known/assetlinks.json`, which must sit at the **root** of the domain.

- Easiest: Cloudflare Pages, Netlify or Vercel (free, work with private repos). Build command `npm run build`, output folder `dist`. The site is served at the root, so `public/.well-known/assetlinks.json` ends up in the right place.
- GitHub Pages project sites live under a folder with the name of the repository, so the asset links file would have to go in a separate `USERNAME.github.io` repo, or you use a custom domain.

Check the deployed site in Chrome DevTools (Lighthouse, PWA / installability) and confirm it loads offline after one visit.

## 2. Create the Android package with Bubblewrap

```bash
npm install -g @bubblewrap/cli
bubblewrap init --manifest=https://YOUR-DOMAIN/manifest.webmanifest
bubblewrap build
```

- Package name: `com.calsandreps.app`. It can never change after release.
- Bubblewrap creates a signing key the first time. Back it up somewhere safe.
- New apps and updates must target **Android 16 (API level 36)** or higher (required since 31 August 2026). Check `targetSdkVersion` in the generated project before uploading.
- Output: `app-release-bundle.aab` (upload this) and `app-release-signed.apk` (for testing on your own phone).
- PWABuilder (pwabuilder.com) is a point-and-click alternative that produces the same kind of package.

## 3. Digital Asset Links

1. In Play Console, after the first upload, open **Test and release, App integrity, App signing** and copy the **SHA-256 certificate fingerprint** of the app signing key.
2. Copy `docs/assetlinks.template.json` to `public/.well-known/assetlinks.json`, fill in your package name and that fingerprint (add the upload key's fingerprint too if you test with a locally signed APK), and deploy.
3. If the link is wrong the app still works, but shows a browser address bar. That bar is the sign to fix this step.

## 4. Play Console set-up

- **Developer account:** one-time US$25 registration. A personal account needs identity verification.
- **Create app:** free app, category Health & Fitness.
- **Store listing:** 512 x 512 icon (`public/icons/icon-512.png`), a 1024 x 500 feature graphic, at least 2 phone screenshots (`docs/screenshots/india/` is a start), short and full descriptions. Keep the wording to general wellness: no medical claims.
- **Privacy policy URL:** `https://YOUR-DOMAIN/privacy.html` (source in `docs/privacy-policy.md`). Add your support email to the store listing; the policy points people there.
- **App content, Health apps declaration:** every app must complete it. Choose Health and fitness: *Nutrition and weight management* and *Activity and fitness*. The app reads no Health Connect data.
- **App content, Data safety:** the answers are in `docs/STORE_LISTING.md`. The app stores data only on the device and has no accounts or ads; it sends error reports for who turned them on. Barcode numbers go to Open Food Facts and videos load from YouTube when the user taps them. With AI logging on, the meal’s words or photo go to an outside AI service through the app’s server, and a packaged product’s name and brand to Open Food Facts (`docs/PRIVACY.md`). Answer the form to match, and re-check it whenever you add features such as cloud sync or AI.
- **Target audience:** 18 and over (the app enforces 18+ at sign-up).
- **Content rating questionnaire**, **Ads:** no ads.

## 5. Closed testing (new personal accounts)

Personal developer accounts created after 13 November 2023 must run a **closed test with at least 12 testers who stay opted in for 14 days in a row** before they can apply for production access. Organisation accounts (which need a D-U-N-S number) are exempt.

- Recruit 15 to 20 people (friends, family, gym mates) so drop-outs don't reset you below 12.
- Ask them to use it for real: log meals and a workout, and send feedback.
- After 14 days, apply for production in Play Console and answer the questions about your testing.

## 6. Release and update

- Promote the closed-test release to production once approved.
- Day-to-day updates: deploy the website. Phones pick up the new version the next time the app is opened, and the offline copy keeps the files of the last two versions only (`public/sw.js`).
- Rebuild the `.aab` only when the wrapper changes (new icon or name, a new target API level each year, new Android permissions).

## Making it stand out ("elite" checklist)

- [x] Works offline, installs to the home screen, light and dark themes
- [x] Full micronutrients for 13,000+ foods, barcode lookups, custom foods
- [x] No account, no tracking, data export and delete
- [ ] Custom domain and a short promo video for the listing
- [ ] Reminders (TWA notification delegation or a Capacitor build)
- [x] Steps read from Health Connect (`@capgo/capacitor-health`, read steps only). **At upload:** in the Health apps declaration tick Health Connect, data type Steps (read), purpose "show the user their daily step count against their goal". Steps stay on the device, so Data safety does not list them. Weight import is not built.
- [ ] Optional cloud sync with sign-in
- [ ] AI meal parsing through a server function, with the database doing the maths
- [ ] Australian Food Composition Database for local staples
