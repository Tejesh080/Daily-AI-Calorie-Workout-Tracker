# Cals and Reps: India Play Store launch, design

Approved by Shivam on 24 November 2026 (chat). Supersedes the Bubblewrap/TWA plan in `docs/PLAY_STORE.md`.

**Change on 25 November 2026 (Shivam's decision):** AI logging and the ₹30 a month paid tier move to after the first launch. Version 1 is free and offline-first, with optional Google sign-in and sync. Australia stays a future market. Release steps are in `docs/RELEASE_CHECKLIST.md`.

## Intent

Ship the existing app as a free Android app on the Indian Google Play Store, with an optional ₹30 a month paid tier. Users in India should be able to log ordinary Indian home food quickly and accurately, see protein and micronutrients against Indian targets, follow workouts, and keep their data across phones.

## Goals

- Android app on Google Play, India only, targeting API 36.
- Indian foods and dishes searchable by their everyday names, with Indian portions (roti, katori, glass).
- Diet type (veg, egg, non-veg, Jain) shapes suggestions.
- Google sign-in with cloud backup and sync (Supabase, Mumbai region).
- AI logging from text and meal photos (DeepSeek via a Supabase Edge Function), paid tier only, with a daily cap. (Moved to after the first launch.)
- Haptics, animations, icon, splash and store assets.
- ₹30 a month subscription through Google Play Billing. (Moved to after the first launch.)

## Non-goals for version 1

iPhone, Australia, phone-number sign-in, Health Connect, Indian languages, live grocery prices.

## Anti-goals

- Anything that reads as medical advice or diagnosis.
- Sending names, emails or weights to the AI provider.
- Breaking offline use: the free app must work fully without a network.
- Losing a user's existing on-device data during any migration.

## Constraints

- Google Play: target API 36; Health apps declaration; account deletion in app and on the web; privacy policy link in the listing and in the app; 12 testers opted in for 14 continuous days on a new personal account.
- Capacitor 8 (targets API 36, min SDK 24).
- The app's origin inside the Android WebView must never change after the first release, because on-device data is stored per origin. Keep Capacitor's default `https://localhost`.
- Indian Nutrient Databank (INDB) data has no licence file. Use it with attribution for development and testing; written permission from the authors is a launch blocker. (27 December 2026: no longer. The paper is under CC BY 4.0 and says that the private sector can use the databank, so credit is what is needed: `docs/PLAY_STORE.md`.)
- ICMR-NIN 2020 RDA values are the reference for Indian micronutrient targets.

## Approaches considered

1. **Wrap the existing web app with Capacitor (chosen).** Keeps the tested code; native plugins for haptics, back button, billing and sign-in; one codebase if iPhone comes later.
2. Trusted Web Activity (Bubblewrap). Simplest, but native sign-in, billing and haptics are weaker and the app depends on the website being up.
3. Rewrite in Flutter or React Native. Months of work and throws away the tested logic.

## Phases

1. Week 1: Android foundation (Capacitor, CI-built APK, audit fixes, video fix).
2. Week 2: India (INDB foods and recipes, portions, synonyms, ICMR-NIN targets, rupees, diet type, Indian meal plans).
3. Week 3: Accounts and sync (Google sign-in, Supabase tables with row-level security, deletion).
4. Week 4: AI logging (Edge Function, quota, confirm screen). Moved to after the first launch.
5. Week 5: Feel (haptics, motion, icon, splash, illustrations, low-end performance).
6. Week 6: Store prep (listing, policy, declarations). The paid tier and Play Billing moved to after the first launch.
7. Weeks 7 to 8: Closed test with 12 testers, Sentry.
8. Launch: production access, staged rollout in India.

## Left to the builder

File layout, library choices within the above, and copy, following the existing code style (vanilla TypeScript, template strings, `data-act` delegation).
