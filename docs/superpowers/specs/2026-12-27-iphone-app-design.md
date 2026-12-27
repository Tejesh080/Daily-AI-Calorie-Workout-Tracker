# The iPhone app, and steps from the iPhone and Apple Watch

Asked by the owner on 27 December 2026: "for iOS we still didn't add connection for connecting data from Apple watch and Apple phone ... Come up with the clear plan firstly". A plan, not built yet.

## What was found (checked at the source on 27 December 2026)

| Question | Answer | Source |
|---|---|---|
| Can the website, or the website on the Home Screen, read steps on an iPhone? | No. Apple Health can only be read by an app installed as an app, with Apple's HealthKit permission | [HealthKit](https://developer.apple.com/documentation/healthkit) |
| Does the Apple Watch need an app of its own? | No. The watch puts its steps into Apple Health on the iPhone, and Health counts phone and watch together without counting twice when it is asked for a sum | the plugin asks with `HKStatisticsCollectionQuery` and `.cumulativeSum` |
| Does our plugin do it? | Yes, `@capgo/capacitor-health` 8.13 has the iPhone part, with the same calls `src/health.ts` already uses | `node_modules/@capgo/capacitor-health/ios` |
| What does it cost? | Apple Developer Program, US$99 a year. Building is free: this repository is public, and GitHub's Macs are free for those | [membership](https://developer.apple.com/programs/whats-included/), [runners](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) |
| Is a Mac needed? | No. GitHub has Macs with Xcode 26 and 27 | [images](https://github.com/actions/runner-images) |
| Android: Google Fit? | Closed to new apps since May 2024 and being replaced. Health Connect is what Google names in its place, and our Android app reads it already | [Fit migration guide](https://developer.android.com/health-and-fitness/health-connect/migration/fit) |
| The new Google Health API, which a website could use? | Not worth it: Google's approval, and above 100 users a yearly security audit by a third party of about US$500 to 4,500. It also mainly serves Fitbit and Pixel Watch | [Google Health API](https://developers.google.com/health), [costs](https://openwearables.io/blog/google-casa-oauth-verification-health-apps) |
| An iPhone shortcut that sends the steps to us? | Works, but each person has to set it up, it cannot read while the phone is locked, and it needs a key for each account. Left out | [an example](https://memory.hamishburke.com/docs/apple-health-shortcut.html) |

## What Apple asks of the app

- **Sign in with Apple beside Google** (guideline 4.8): an app with Google sign-in must offer one that can hide the email address. Supabase takes it with only the app id for the iPhone app. Someone who signs in with Apple there can use the same account on Android or the website only if the button is offered there too, which needs a key renewed every six months: later, if asked for.
- **Deleting the account in the app** (5.1.1 v): there already. With Apple's sign-in the deletion also has to cancel that sign-in at Apple.
- **More than a website in a frame** (4.2): the app is whole on the phone, works offline, and has Health, the camera, reminders and vibration.
- **Health data** (5.1.3, 2.5.1): never for advertising, said in the policy. We only read, and only steps.
- **AI** (5.1.2 i): say that the photo or the words go to an AI service, and ask before the first time.
- Built with Xcode 26 or later. An age rating, the privacy answers, screenshots, a support address, and for the EU the trader status.

## What an iPhone never tells us

Apple does not say when somebody refused to share steps: the answer is then simply empty. Since iOS 27 people can also share a recent part of their history only. So:
- after connecting, an empty answer is worded as "No steps came in. Check Health, Sharing, Apps", never as 0 steps;
- an empty day never replaces a number that is there;
- two weeks are read, as on Android.

## Stages

1. **The app itself, in Apple's simulator** (nothing needed from the owner). `ios/` with Capacitor 8, a workflow on GitHub's Macs, the app id `com.calsandreps.app`, icon and splash, the clock and the home bar, back gestures, files and photos, reminders, the camera, YouTube. Every place that means Android when it says `isNative()` is gone through (`src/health.ts`, `src/views/steps.ts`, `src/crash.ts`, `src/video.ts`, `src/views/settings.ts`, `src/native.ts`), and the page's own address in the iPhone app is settled for good, since the data hangs on it.
2. **Steps from Apple Health.** Words for Apple Health in place of Health Connect, the rules above, tests, and a run in the simulator with steps put into Health.
3. **Accounts.** Sign in with Apple, Google on the iPhone, the deletion, and what was logged in Safari or on the Home Screen coming along by signing in (or a backup).
4. **On real iPhones** through TestFlight, Apple's test app: the owner's friend, with a watch if there is one. Steps in the app against steps in Health, for a week.
5. **App Store**: screenshots, texts, privacy answers, review.

Later, if wanted: a widget, weight from Health, workouts to and from Health. Each needs a permission of its own, and the owner's yes.

## Who does what

The owner: join the Apple Developer Program (their identity and card), make a key in App Store Connect and put it into GitHub's secrets, make the app's entry there, one iPhone client in Google Cloud, switch Apple on in Supabase, try it on an iPhone, press Submit. Each with written steps when its turn comes. Everything else is built here.

## Not known yet

Whether the owner has an iPhone and a watch at hand, and in whose name the app is sold: with a personal membership the App Store shows the person's own name as the seller.
