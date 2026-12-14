// The device check's failure report (scripts/device-check-failed.sh). Its artifact lives in blob storage that some
// readers cannot reach, so the essentials must also be in the job log.
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

// Windows has no sh of its own; Git for Windows brings one.
const SH = process.platform === 'win32' ? ['C:\\Program Files\\Git\\bin\\sh.exe', 'C:\\Program Files (x86)\\Git\\bin\\sh.exe'].find((p) => existsSync(p)) ?? 'sh' : 'sh';

function runReport(adb = 'case "$*" in *crash*) echo "FATAL EXCEPTION: main";; *) echo "12-09 21:21:01 W chromium: slow frame"; echo "12-09 21:21:02 I unrelated: noise";; esac', live?: string) {
  const dir = mkdtempSync(join(tmpdir(), 'devcheck-'));
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  // Stand-ins for adb and sudo, so the script runs without an emulator.
  const fake = (name: string, body: string) => {
    writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(bin, name), 0o755);
  };
  fake('adb', adb);
  fake('sudo', 'echo "kernel: emulator was here"');
  const out = join(dir, 'out');
  mkdirSync(out);
  // The device log the check records on the test machine while it runs, so it outlives the emulator.
  if (live) writeFileSync(join(out, 'logcat-live.txt'), live);
  const r = spawnSync(SH, ['scripts/device-check-failed.sh'], { env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}`, OUT: out }, encoding: 'utf8' });
  return { ...r, out };
}

/** The lines of one ::group:: section of the job log. */
const group = (log: string, title: string) => log.split('::group::').find((g) => g.startsWith(title))?.split('::endgroup::')[0] ?? '';

describe('the device check failure report', () => {
  const r = runReport();

  it('still fails the job and keeps the files for the artifact', () => {
    expect(r.status).toBe(1);
    for (const f of ['runner-state.txt', 'crash-buffer.txt', 'logcat-after-failure.txt']) expect(existsSync(join(r.out, f))).toBe(true);
  });

  it('prints the test machine state into the job log', () => {
    expect(r.stdout).toContain('--- memory');
    expect(r.stdout).toContain('kernel: emulator was here');
  });

  it('prints the crash buffer and the app and graphics lines of the device log, without the rest', () => {
    expect(r.stdout).toContain('FATAL EXCEPTION: main');
    const app = group(r.stdout, 'App, WebView and graphics lines');
    expect(app).toContain('chromium: slow frame');
    expect(app).not.toContain('unrelated: noise');
  });
});

describe('the device check failure report after the emulator died', () => {
  const lines = ['12-09 21:40:00 I ActivityManager: early noise', ...Array.from({ length: 100 }, (_, i) => `12-09 21:41:${String(i % 60).padStart(2, '0')} I filler: line ${i}`), '12-09 21:42:00 W chromium: lost the GPU', '12-09 21:42:01 E SurfaceFlinger: last words'];
  const r = runReport('echo "- waiting for device -"', lines.join('\n') + '\n');

  it('reads the app and graphics lines from the log recorded while the check ran', () => {
    expect(group(r.stdout, 'App, WebView and graphics lines')).toContain('chromium: lost the GPU');
  });

  it('prints the last lines of that log whatever they are, since they show how the emulator ended', () => {
    const last = group(r.stdout, 'Last lines of the device log');
    expect(last).toContain('SurfaceFlinger: last words');
    expect(last).toContain('filler: line 99');
    expect(last).not.toContain('ActivityManager: early noise');
  });
});
