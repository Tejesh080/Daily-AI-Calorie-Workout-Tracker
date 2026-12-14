import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Every main build is published as a pre-release with its debug APK, so the owner's phone updates itself through
// Obtainium (docs/ANDROID.md). The tag and the app's version name must match, or Obtainium cannot tell an update.
const wf = readFileSync('.github/workflows/android.yml', 'utf8');
const gradle = readFileSync('android/app/build.gradle', 'utf8');
const step = wf.slice(wf.indexOf('- name: Publish the test build'), wf.indexOf('release-aab:'));

describe('test builds that update themselves', () => {
  it('names each test build after its build number, debug only', () => {
    expect(gradle).toMatch(/def testBuild = project\.findProperty\('testBuild'\)/);
    expect(gradle).toMatch(/debug \{[^}]*versionNameSuffix "-test\.\$\{testBuild\}"/);
    expect(wf).toMatch(/assembleDebug --no-daemon -PtestBuild=\$\{\{ github\.run_number \}\}/);
  });
  it('publishes only from main, as the latest full release, tagged with the same version name', () => {
    // a push to main and Run workflow on main both publish; pull requests never do
    expect(step).toContain("if: github.event_name != 'pull_request' && github.ref == 'refs/heads/main'");
    expect(step).toMatch(/tag="v\$\{base\}-test\.\$\{\{ github\.run_number \}\}"/);
    expect(step).toContain('--latest');
    expect(step).not.toContain('--prerelease'); // Obtainium skips pre-releases unless a switch is on
    expect(wf).toMatch(/permissions:\s*\n\s*contents: write/);
  });
  it('keeps only the last few test builds', () => {
    expect(step).toMatch(/gh release delete/);
    expect(step).toContain('--cleanup-tag');
  });
  it('signs every test build with the one key from the secret, and publishes none signed with another', () => {
    // The build cache never kept the key: builds 508 to 523 each had a new one, so no update would install.
    expect(wf).not.toContain('debug.keystore\n          key: android-debug-keystore');
    expect(wf).toContain('DEBUG_KEYSTORE: ${{ secrets.ANDROID_DEBUG_KEYSTORE_BASE64 }}');
    expect(wf).toContain('DEBUG_KEYSTORE_FILE=$RUNNER_TEMP/debug.keystore');
    // Gradle signs with that file, and the finished APK is checked against it before anything is published
    expect(gradle).toMatch(/def sharedDebugKey = System\.getenv\('DEBUG_KEYSTORE_FILE'\)/);
    expect(gradle).toMatch(/signingConfigs \{\s*debug \{\s*if \(sharedDebugKey\) \{\s*storeFile file\(sharedDebugKey\)/);
    const check = wf.slice(wf.indexOf('- name: Check the APK is signed with the one key'));
    expect(check).toContain('apksigner" verify --print-certs');
    expect(check.indexOf('exit 1')).toBeLessThan(check.indexOf('- name: Publish the test build'));
    const guard = wf.slice(wf.indexOf('- name: Stop before publishing'), wf.indexOf('- name: Publish the test build'));
    expect(guard).toContain("steps.debugkey.outputs.shared != '1'");
    expect(guard).toContain('exit 1');
  });
  it('never touches the Play release signing', () => {
    expect(step).not.toMatch(/KEYSTORE|bundleRelease/);
  });
});
