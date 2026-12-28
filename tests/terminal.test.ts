import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const indexCss = readFileSync('src/styles/index.css', 'utf8');
const rules = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const indexRules = rules(indexCss);

const last = String.raw`\.entry:not\(:has\(~ \.entry:not\(\[hidden\]\)\)\):not\(\.intro\)`;

it('draws contiguous per-entry rails, and stops the last one on show at its station', () => {
  expect(indexRules).toMatch(/\.entry::before\s*\{[^}]*top:\s*0[^}]*bottom:\s*0[^}]*width:\s*var\(--track-w\)[^}]*background:\s*var\(--net\)[^}]*opacity:\s*var\(--track-alpha\)/);
  expect(indexRules).toMatch(new RegExp(`${last}::before\\s*\\{[^}]*bottom:\\s*auto[^}]*height:\\s*var\\(--at\\)`));
});

it('ends in a quiet bar centred under that station, which turns to ink when reached', () => {
  expect(indexRules).toMatch(new RegExp(`${last}::after\\s*\\{[^}]*top:\\s*calc\\(var\\(--at\\) - var\\(--track-w\\) / 2\\)[^}]*width:\\s*calc\\(2 \\* var\\(--station-d\\)\\)[^}]*height:\\s*var\\(--track-w\\)[^}]*background:\\s*var\\(--net\\)`));
  expect(indexRules).toMatch(/\.entry\.is-reached::after\s*\{[^}]*background:\s*var\(--fg\)/);
});

it('never runs the route onto the footer', () => {
  expect(indexRules).not.toMatch(/[^{}]*\.site-foot[^{}]*\{/);
});
