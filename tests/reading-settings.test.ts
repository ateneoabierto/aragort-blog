import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SCHEMA, SIZE_PERCENT, type Key } from '../src/lib/settings';

const panel = readFileSync('src/components/ReadingSettings.astro', 'utf8');
const css = readFileSync('src/styles/global.css', 'utf8');
const split = panel.indexOf('<details class="mas">');

describe('Ajustes', () => {
  it('puts theme, size and typeface first, and the rest under "Más ajustes"', () => {
    const first = panel.slice(panel.indexOf('<section'), split);
    expect(split).toBeGreaterThan(0);
    for (const mark of ['data-key="theme"', 'data-size-step', 'data-key="font"']) expect(first).toContain(mark);
    for (const mark of ['data-key="focus"', 'data-ajustes-reset']) expect(first).not.toContain(mark);
  });

  it('still offers every setting and every value', () => {
    for (const key of Object.keys(SCHEMA) as Key[]) {
      if (key === 'size') continue; // two buttons that walk the steps
      if (['focus', 'links', 'motion'].includes(key)) {
        expect(panel).toMatch(new RegExp(`value="${SCHEMA[key].values[1]}" data-key="${key}"`));
        continue;
      }
      const list = panel.match(key === 'theme' ? /const themes = (.*);/ : key === 'font' ? /const fonts = (.*);/ : new RegExp(`key: '${key}', options: (.*) \\}`))![1]!;
      expect([...list.matchAll(/\['([^']+)'/g)].map((m) => m[1])).toEqual([...SCHEMA[key].values]);
    }
  });

  it('shows the size the stylesheet applies', () => {
    for (const step of SCHEMA.size.values) {
      const rule = css.match(new RegExp(`data-size="${step}"\\] \\{ --scale: ([\\d.]+)`));
      expect(SIZE_PERCENT[step]).toBe(Math.round(Number(rule?.[1] ?? 1) * 100));
    }
  });
});
