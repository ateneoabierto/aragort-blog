import { globSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/** The things that make the pages read as one site (DESIGN.md, "Controls"). */
const files = globSync('src/**/*.{astro,css}').map((f) => [f, readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')] as const);

it('takes every control corner from the tokens', () => {
  const loose = files.flatMap(([f, css]) => [...css.matchAll(/border-radius:\s*([^;}]+)/g)].map((m) => m[1]!.trim())
    .filter((v) => !/^(var\(|0 var\(|50%|0$|[1-3]px$)/.test(v)).map((v) => `${f}: ${v}`));
  expect(loose).toEqual([]);
});

it('labels every section the same way', () => {
  const page = readFileSync('src/pages/escritos/[slug].astro', 'utf8');
  expect(page).toMatch(/<h2 class="sec-k" id="encorto-title">Las tres ideas/);
  expect(readFileSync('src/components/Lost.astro', 'utf8')).toMatch(/<h2 class="sec-k" id="onward-t">/);
  expect(readFileSync('src/scripts/note-panel.ts', 'utf8')).toContain("el('summary', 'sec-k'");
});

it('keeps one page title: in the panel, "Sobre mí" is a heading under it', () => {
  expect(readFileSync('src/components/AboutContent.astro', 'utf8')).toContain("const Title = compact ? 'h2' : 'h1';");
});

it('eases the rail into its colours, and leaves unread stars hollow', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  expect(css).toMatch(/\.net\.live :is\(line, circle\) \{ transition: stroke/);
  expect(css).toMatch(/\.net\[data-dim\] circle\[data-star\]:not\(\.on\) \{ fill: var\(--bg\)/);
  expect(readFileSync('src/scripts/reading.ts', 'utf8')).toContain("classList.toggle('live'");
});
