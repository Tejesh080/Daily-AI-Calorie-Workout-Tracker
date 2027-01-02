import type { CapacitorConfig } from '@capacitor/cli';

// Do not set server.hostname or server.url: the app's internal address (https://localhost) must never change,
// because the phone stores the user's log per address and a change would hide their data.
const config: CapacitorConfig = {
  // Never change it: on the phone a new id is a new app, with none of the old one's data (src/brand.ts).
  appId: 'com.calsandreps.app',
  appName: 'Cals and Reps',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    // Never true: the keyboard then gets no text box but single key presses, and Google's says "Voice input not supported
    // here" (owner, 27 December 2026).
    captureInput: false,
  },
  plugins: {
    SystemBars: { insetsHandling: 'css', style: 'DARK' }, // white signs on the orange start; the first screen has its own (barSigns() in src/native.ts)
    SplashScreen: { launchAutoHide: false, backgroundColor: '#B23213', showSpinner: false },
    // Google only. The plugin bundles every provider it is not told to leave out, and Facebook's brings its SDK and the
    // advertising ID permission with it (scripts/check-permissions.mjs looks at what was really built).
    SocialLogin: { providers: { google: true, facebook: false, apple: false, twitter: false } },
  },
};

export default config;
