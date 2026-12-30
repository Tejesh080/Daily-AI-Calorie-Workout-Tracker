# Android app

The Android app is the same web app wrapped with Capacitor 8. Everything in `src/` runs inside it. The `android/` folder is the native project (target API 36, minimum Android 8, API 26).

## Install the test app on your phone (no Android Studio needed)

Every push builds a test APK on GitHub.

1. Open the repo on GitHub, go to **Actions**, then **Android**, and open the latest green run.
2. Under **Artifacts**, download `cals-and-reps-debug-apk` and unzip it on your phone (or download on your computer and copy `app-debug.apk` across).
3. Open `app-debug.apk` on the phone. Android asks to allow installs from that app (Files or Chrome): allow it once.

The test app is signed with a debug key, so you can't install the Play Store version over it later. Uninstall it first, which also deletes its data.

## Let the test app update itself (Obtainium)

Every build of `main` is also published as a release named after its version, for example `v3.0.0-test.245`, holding `cals-and-reps-test.apk`. Only the last five are kept. The app's version name matches the tag (`3.0.0-test.245`), so Obtainium, a free open-source app updater, can tell when a newer build is out and install it over the old one. Every build is signed with the same debug key (see "The test app's signing key" below), so your data stays.

Set it up once:

1. **Install Obtainium** from its GitHub releases (github.com/ImranR98/Obtainium, the `app-arm64-v8a-release.apk` for most phones) and allow installs from your browser or Files app when Android asks.
2. Tap **Add app**, enter `https://github.com/Tejesh080/Daily-AI-Calorie-Workout-Tracker` and tap **Add**. The repo is public, so no token is needed. If it says it could not find a suitable release, builds 248 and earlier were pre-releases: switch on **Include prereleases** further down the form.
3. Only if Obtainium says GitHub is limiting its requests: make a fine-grained GitHub token with no extra permissions (your picture, **Settings**, **Developer settings**, **Personal access tokens**, **Fine-grained tokens**, **Generate new token**, **Public repositories (read-only)**), then in Obtainium open **Settings**, find **GitHub** under source-specific settings and paste it into **GitHub personal access token**. Paste it only into Obtainium, never into a chat, an issue or the repo.
4. Tap the app in Obtainium, then **Install**. Android asks to allow installs from Obtainium: allow it. It installs over the test app you already have and keeps your data. If Android says the package conflicts, the old APK was signed with an older key: back up from Settings in Cals and Reps, uninstall it, install from Obtainium, then restore the backup.

**The app id changed on 10 December 2026** (from `com.cutto90.app` to `com.calsandreps.app`). To Android that is a new app, installed next to the old one, and it starts empty. To move over: in the old app, **Settings**, back up; in Obtainium, remove the app and add the repo again (step 2); install; in the new app, **Settings**, restore the backup; then uninstall the old app.

## The test app's signing key (once)

Android installs an update only when it is signed with the same key as the app on the phone. Every test build is signed with one debug key kept in the GitHub secret `ANDROID_DEBUG_KEYSTORE_BASE64`; without it, `main` publishes no test build (the Android workflow stops with an error saying so). Until 14 December 2026 the key was kept in the build cache, which never restored it, so every build had a new key and Obtainium showed "signed with a different certificate". Make the key once, on your own computer (keytool comes with Java or Android Studio):

```bash
keytool -genkeypair -keystore debug.keystore -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US"
```

Then copy it as text: `base64 -w0 debug.keystore` on Linux, `base64 -i debug.keystore | pbcopy` on a Mac, or in Windows PowerShell `[Convert]::ToBase64String([IO.File]::ReadAllBytes("debug.keystore")) | Set-Clipboard`. In GitHub open the repo's **Settings**, **Secrets and variables**, **Actions**, **New repository secret**, name it `ANDROID_DEBUG_KEYSTORE_BASE64` and paste. Keep `debug.keystore` with your backups and never commit it. The passwords are Android's standard debug ones; the key only signs test builds, never the Play Store app.

Then run the workflow again (**Actions**, **Android**, **Run workflow** on `main`). A phone that has an app signed with an older key needs one last reinstall: in Cals and Reps, **Settings**, back up; uninstall it; install from Obtainium; restore the backup. Every later update installs over it.

After that, Obtainium checks for a new build in the background (every few hours; change it under **Settings**, **Background update checking**) and shows a notification. Tap **Update**. On Android 12 and later you can switch on background updates in Obtainium's settings so it installs them without asking.

## Run it from Android Studio

1. Install Node 22 and Android Studio (any 2025 or later version), then open Android Studio once so it installs the Android SDK.
2. In a terminal:
   ```bash
   git clone https://github.com/Tejesh080/Daily-AI-Calorie-Workout-Tracker.git Cals-and-Reps
   cd Cals-and-Reps
   npm ci
   npm run android             # builds the web app and copies it into android/
   ```
3. In Android Studio choose **Open** and pick the `android` folder. Wait for Gradle sync to finish.
4. On the phone, turn on **Developer options** (Settings, About phone, tap Build number 7 times), then **USB debugging**. Connect by USB and accept the prompt.
5. Press **Run**. After changing code, run `npm run android` again and press Run.

## Create the upload key (once, before the first Play Store upload)

Google Play needs every release signed with your upload key. Create it on your own computer and keep it safe: if you lose it, Google can reset it, but that takes days.

```bash
keytool -genkeypair -v -keystore cut90-upload.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000
```

Back the `.jks` file and both passwords up in your password manager. Never commit the file or paste the passwords into a chat.

Then add four secrets in GitHub (**Settings**, **Secrets and variables**, **Actions**, **New repository secret**):

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | output of `base64 -w0 cut90-upload.jks` (on Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("cut90-upload.jks"))`) |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | `upload` |
| `ANDROID_KEY_PASSWORD` | the key password |

From then on, every push to `main` also builds a signed `cals-and-reps-release-aab`, ready to upload to Play Console.

## Before the first Play Store upload

- **App id.** `com.calsandreps.app`, in `capacitor.config.ts`, `android/app/build.gradle` and the Java package. After the first upload it can never change.
- **Version.** Raise `versionCode` in `android/app/build.gradle` by one for every upload, and keep `versionName` in step with `package.json`.
- **Icons.** `python3 scripts/make_android_icons.py` regenerates the launcher icons and the mark of the launch screen (`drawable/splash_mark.xml`) from the barbell. The launch screen has the page’s own ground, light or dark, and the page draws the same mark in the same place (`src/opening.ts`).

## What to check on a real phone

- The Android back button closes an open sheet first, then returns to Today, then leaves the app.
- The status bar and gesture bar never cover the header, tabs or the food sheet.
- Vibration on ticking a set, logging food, removing food and finishing a workout (Settings has an off switch).
- Barcode scanning asks for the camera only when you tap Scan.
- Technique videos play inside the app. They load through `https://calsandreps.vercel.app/yt.html`, so they work once this branch is merged and deployed.
- Everything except videos and barcode lookups works in flight mode.

## Health Connect

The app reads steps, weight, workouts, distance and calories burned (`src/health.ts`) through `@capgo/capacitor-health`. The plugin's manifest declares every health permission it can use; `android/app/src/main/AndroidManifest.xml` removes all others, and `scripts/check-permissions.mjs` fails the build if any permission the app does not need is in the merged manifest, a health permission or another. Health Connect needs Android 8 (API 26), so that is now the lowest Android version the app installs on (it was Android 7). On Android 14 and later Health Connect is part of the system and counts steps from the phone itself; on older versions the user needs the Health Connect app.
