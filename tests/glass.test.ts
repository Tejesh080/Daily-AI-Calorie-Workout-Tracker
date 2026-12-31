import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { waiting } from '../src/feedback';
import { dropStretch } from '../src/glass';

// The glass that glides over to the tab that is chosen, and the tube of liquid while the AI reads a meal.

const css = readFileSync('src/styles.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('the drop over the chosen tab', () => {
  it('stretches more the further it goes, and never past a third', () => {
    expect(dropStretch(0.5)).toBeCloseTo(1.12);
    expect(dropStretch(-1)).toBeCloseTo(1.24);
    expect(dropStretch(1.5)).toBeCloseTo(1.34);
    expect(dropStretch(3)).toBeCloseTo(1.34);
  });
  it('springs a little past the tab and back, inside the time limit, and plays the stretch on each move', () => {
    expect(css).toMatch(/\.tabs \.ind\{transition:left 280ms linear\(0,[^)]*1\.04 42%[^)]*\),opacity 160ms var\(--out\)\}/);
    expect(css).toMatch(/\.tabs \.ind\.go\{animation:drop 280ms var\(--out\)\}/);
    expect(css).toMatch(/@keyframes drop\{35%\{scale:var\(--sx,1\.2\) \.86\}\}/);
    const app = readFileSync('src/app.ts', 'utf8');
    expect(app).toContain("if (was !== '' && i != null && !tabs.classList.contains('noind')) dropMove(tabs, x - +was);");
    expect(app).toContain("tabs.classList.toggle('noind', i == null);");
  });
});

// Approved on 31 December 2026 in place of the colours of a rainbow round the screen and a dark pill: a tube of glass whose liquid runs to and fro.
describe('while the AI reads a meal', () => {
  it('says what is being read over a tube whose liquid runs to and fro, and the tube is silent', () => {
    expect(waiting('Reading your meal')).toMatch(/^<div class="wait"><span class="tube" aria-hidden="true"><i class="eat"><\/i><\/span><p>Reading your meal<\/p><\/div>$/);
    expect(css).toContain('@keyframes flow{');
    expect(css.match(/[^{}]*\{[^{}]*animation:flow [^{}]*infinite[^{}]*\}/g)).toHaveLength(1);
  });
  it('has no light round the screen, no pill and no colours of a rainbow any more', () => {
    for (const f of ['index.html', 'src/styles.css', 'src/glass.ts', 'src/feedback.ts', 'src/views/ai.ts']) expect(readFileSync(f, 'utf8'), f).not.toMatch(/aura|class="tpill|\.tpill|\.thinking|conic-gradient/);
  });
});
