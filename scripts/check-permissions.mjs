// Fails the build if the Android app ends up asking for anything it does not need. Plugins bring permissions of their
// own: the health plugin declares every one it can use, and the sign-in plugin brought the Facebook SDK with the
// advertising ID until 22 December 2026. AndroidManifest.xml and capacitor.config.ts leave those out; this check looks
// at what was really built, so a plugin update cannot slip one in unnoticed. Google Play reviews every one.
// A new permission needs the owner's yes, a line here and, if it reads something about the person, the privacy policy.
// Run after a Gradle build: node scripts/check-permissions.mjs
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ALLOWED = new Set([
  'android.permission.INTERNET',
  'android.permission.ACCESS_NETWORK_STATE', // whether the phone is online, given without asking
  'android.permission.CAMERA', // barcodes and meal photos, asked for when used
  'android.permission.POST_NOTIFICATIONS', // reminders and the end of a rest, asked for when used
  'android.permission.RECEIVE_BOOT_COMPLETED', // reminders survive a restart of the phone
  'android.permission.WAKE_LOCK',
  'android.permission.VIBRATE',
  // What is read from Health Connect, each shown on a screen (src/health.ts; owner, 27 December 2026).
  'android.permission.health.READ_STEPS',
  'android.permission.health.READ_WEIGHT',
  'android.permission.health.READ_EXERCISE',
  'android.permission.health.READ_DISTANCE',
  'android.permission.health.READ_ACTIVE_CALORIES_BURNED',
  'android.permission.USE_CREDENTIALS', // Google sign-in
  'android.permission.USE_BIOMETRIC',
  'android.permission.USE_FINGERPRINT',
  'com.calsandreps.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION', // Android's own guard, not a request
]);
const NEEDED = [...['STEPS', 'WEIGHT', 'EXERCISE', 'DISTANCE', 'ACTIVE_CALORIES_BURNED'].map((k) => `android.permission.health.READ_${k}`), 'android.permission.ACCESS_NETWORK_STATE'];

/** What is wrong with a merged AndroidManifest.xml, in words. Empty when all is well. */
export function problems(xml) {
  const found = [...xml.matchAll(/<uses-permission(?:-sdk-\d+)?\b[^>]*?android:name="([^"]+)"/g)].map((m) => m[1]);
  return [
    ...found.filter((p) => !ALLOWED.has(p)).map((p) => `not allowed: ${p}`),
    ...NEEDED.filter((p) => !found.includes(p)).map((p) => `missing: ${p}`),
    ...(/android:name="com\.facebook\./.test(xml) ? ['the Facebook SDK is in the app'] : []),
    // Without it Android 11 and later hide the camera app from this one, and "Take a photo" opens the photo picker.
    ...(/<queries>[\s\S]*?android\.media\.action\.IMAGE_CAPTURE[\s\S]*?<\/queries>/.test(xml) ? [] : ['missing: the camera app under <queries>']),
  ];
}

const ROOT = 'android/app/build/intermediates';
function find(dir, out = []) {
  let names = [];
  try {
    names = readdirSync(dir);
  } catch {
    return out;
  }
  for (const n of names) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) find(p, out);
    else if (n === 'AndroidManifest.xml' && /merged_manifest/.test(p)) out.push(p);
  }
  return out;
}

function main() {
  const files = find(ROOT);
  if (!files.length) {
    console.error(`No merged AndroidManifest.xml under ${ROOT}. Build the app first; this check must not pass without looking.`);
    process.exit(1);
  }
  let bad = false;
  for (const f of files) {
    const wrong = problems(readFileSync(f, 'utf8'));
    if (wrong.length) {
      bad = true;
      console.error(`${f}\n  ${wrong.join('\n  ')}`);
    } else console.log(`${f}: only the permissions the app needs`);
  }
  process.exit(bad ? 1 : 0);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
