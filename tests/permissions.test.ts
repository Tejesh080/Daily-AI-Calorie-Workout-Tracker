// What the Android app is allowed to ask for. Found on 22 December 2026: with the Google sign-in plugin came the
// whole Facebook SDK, the advertising ID permission and four ad service permissions, in an app whose privacy policy
// says it has no ads. The plugin bundles every provider unless told not to, and the build's check looked at health
// permissions only.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import config from '../capacitor.config';
// @ts-expect-error a plain script, without types
import { problems } from '../scripts/check-permissions.mjs';

const manifest = (perms: string[], app = '') => `<manifest package="com.calsandreps.app"><queries><intent><action android:name="android.media.action.IMAGE_CAPTURE" /></intent></queries>${perms.map((p) => `<uses-permission android:name="${p}" />`).join('\n')}<application>${app}</application></manifest>`;
const GOOD = ['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE', 'android.permission.CAMERA', 'android.permission.POST_NOTIFICATIONS', 'android.permission.VIBRATE', 'android.permission.RECEIVE_BOOT_COMPLETED', 'android.permission.WAKE_LOCK', 'android.permission.health.READ_STEPS', 'android.permission.health.READ_WEIGHT', 'android.permission.health.READ_EXERCISE', 'android.permission.health.READ_DISTANCE', 'android.permission.health.READ_ACTIVE_CALORIES_BURNED', 'android.permission.USE_CREDENTIALS', 'android.permission.USE_BIOMETRIC', 'android.permission.USE_FINGERPRINT', 'com.calsandreps.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'];

// The owner, 27 December 2026: "why can't I use the Google keyboard mic here". With it the keyboard gets single key presses, no text box.
it('gives the keyboard a real text box, so that its mic works', () => {
  expect(config.android?.captureInput).toBe(false);
});

describe('the permissions of the built app', () => {
  it('accepts what the app needs', () => {
    expect(problems(manifest(GOOD))).toEqual([]);
  });
  it.each(['com.google.android.gms.permission.AD_ID', 'android.permission.ACCESS_ADSERVICES_AD_ID', 'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE', 'android.permission.ACCESS_FINE_LOCATION', 'android.permission.SCHEDULE_EXACT_ALARM', 'android.permission.health.READ_HEART_RATE'])('refuses %s', (p) => {
    expect(problems(manifest([...GOOD, p])).join()).toContain(p);
  });
  it('refuses permissions only newer Android versions ask for', () => {
    expect(problems(manifest(GOOD).replace('<application>', '<uses-permission-sdk-23 android:name="android.permission.READ_CONTACTS" /><application>')).join()).toContain('READ_CONTACTS');
  });
  it('has the same kinds in the app, in the manifest and in the check', async () => {
    const { readFileSync } = await import('node:fs');
    const kept = [...readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8').matchAll(/<uses-permission android:name="android\.permission\.health\.(\w+)" \/>/g)].map((m) => m[1]).sort();
    expect(kept).toEqual(['READ_ACTIVE_CALORIES_BURNED', 'READ_DISTANCE', 'READ_EXERCISE', 'READ_STEPS', 'READ_WEIGHT']);
    const { KINDS } = await import('../src/health');
    expect([...KINDS].sort()).toEqual(['calories', 'distance', 'steps', 'weight', 'workouts']);
  });
  it('refuses a build without the steps permission, and one with the Facebook SDK in it', () => {
    expect(problems(manifest(GOOD.filter((p) => !p.includes('READ_STEPS')))).join()).toContain('READ_STEPS');
    expect(problems(manifest(GOOD, '<activity android:name="com.facebook.FacebookActivity" />')).join()).toContain('Facebook');
  });
});

// The owner, 25 December 2026, on a Pixel 8 Pro: "I'm only able to upload the photos but not take a photo". Since Android 11
// an app has to name the other apps it looks for. Ours did not, was told that the phone has no camera app, and opened the
// photo picker for "Take a photo".
describe('taking a photo', () => {
  it('names the camera app, in the manifest and in what is built', () => {
    expect(readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8')).toMatch(/<queries>\s*<intent>\s*<action android:name="android\.media\.action\.IMAGE_CAPTURE" \/>/);
    expect(problems(manifest(GOOD).replace(/<queries>[\s\S]*<\/queries>/, ''))).toEqual(['missing: the camera app under <queries>']);
  });
  it('is asked for by a box of its own beside the one for photos already on the phone', () => {
    const ai = readFileSync('src/views/ai.ts', 'utf8');
    expect(ai).toContain('id="aif" type="file" accept="image/*" capture="environment"');
    expect(ai).toMatch(/id="aifpick" type="file" accept="image\/\*" class/);
  });
});

// Found on 22 December 2026: with no signal, "Play video" opened an empty black box. An Android WebView only follows the
// network when the app may ask about it; without that navigator.onLine says true whatever the phone is doing.
describe('knowing whether the phone is online', () => {
  it('needs the network state permission, which Android gives without asking', () => {
    expect(readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8')).toContain('<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />');
    expect(problems(manifest(GOOD.filter((p) => !p.includes('NETWORK_STATE')))).join()).toContain('ACCESS_NETWORK_STATE');
  });
});

describe('Google sign-in', () => {
  it('is the only way to sign in that the app bundles', () => {
    expect((config.plugins?.SocialLogin as { providers: Record<string, boolean> } | undefined)?.providers).toEqual({ google: true, facebook: false, apple: false, twitter: false });
  });
  it('the advertising ID stays out whatever a library asks for', () => {
    expect(readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8')).toMatch(/com\.google\.android\.gms\.permission\.AD_ID" tools:node="remove"/);
  });
});
