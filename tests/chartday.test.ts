import { describe, expect, it, vi } from 'vitest';

/** The Progress view brings in the food sheet, which listens on the page as it loads: a stand-in page lets it load here. */
async function load() {
  vi.stubGlobal('document', { addEventListener: () => {} });
  try {
    return await import('../src/views/progress');
  } finally {
    vi.unstubAllGlobals();
  }
}

describe('Open a day from the Progress chart', () => {
  it('offers Open day for calories, protein and water on a day with data', async () => {
    const { dayButton } = await load();
    for (const m of ['k', 'p', 'h'] as const) {
      const h = dayButton(m, { d: '2026-12-08', v: 1800, a: null });
      expect(h).toContain('data-act="tdday"');
      expect(h).toContain('data-k="2026-12-08"');
      expect(h).toContain('Open day');
      expect(h).toContain('<span class="sr">: 8 December</span>');
    }
  });
  it('opens the steps sheet for steps and the weigh-in sheet for weight', async () => {
    const { dayButton } = await load();
    expect(dayButton('s', { d: '2026-12-08', v: 7000, a: null })).toContain('data-act="tdsteps"');
    const w = dayButton('w', { d: '2026-12-08', v: 88.2, a: 88.5 });
    expect(w).toContain('data-act="tdweight"');
    expect(w).toContain('data-k="2026-12-08"');
    expect(w).toContain('>Change<span class="sr"> the weigh-in of 8 December</span>');
    expect(dayButton('s', { d: '2026-12-08', v: 7000, a: null })).toContain('>Change<span class="sr"> the steps of 8 December</span>');
  });
  it('sits in a line that keeps its height, so the page does not jump while a finger drags', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/styles.css', 'utf8');
    expect(css).toMatch(/\.tday\{display:flex;[^}]*align-items:center;[^}]*min-height:max\(40px,calc\(var\(--fs-note\) \* 2\.8 \* var\(--ts,1\)\)\)/);
    expect(css).toMatch(/\.tday \.link\{flex:none;margin-left:auto/);
  });
  it('shows no button on a day with nothing logged', async () => {
    const { dayButton } = await load();
    for (const m of ['w', 'k', 'p', 's', 'h'] as const) expect(dayButton(m, { d: '2026-12-08', v: null, a: 88.5 })).toBe('');
  });
});
