import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { scriptHashes } from '../scripts/csp.mjs';
import { article, jsonLd, profile, website } from '../src/lib/schema';
import { THEME_BG } from '../src/lib/settings';

it('says what a post is, who wrote it and when', () => {
  const post = article({ title: 'T', slug: 's', date: '2026-01-02' }, '2026-03-04');
  expect(post).toMatchObject({ '@type': 'BlogPosting', headline: 'T', url: 'https://aragort.com/escritos/s/', datePublished: '2026-01-02', dateModified: '2026-03-04' });
  expect(article({ title: 'T', slug: 's', date: '2026-01-02' }, null).dateModified).toBe('2026-01-02');
});

it('names the site and its author, and never gives an address away', () => {
  const all = jsonLd([website('d'), profile()]);
  expect(all).toContain('"@type":"WebSite","name":"David Aragort"');
  expect(all).not.toMatch(/@aragort|mailto|"email"/);
});

it('cannot be closed by the text it carries', () => {
  expect(jsonLd({ a: '</script><script>' })).not.toContain('<');
});

it('is data: the policy does not have to name it', () => {
  expect(scriptHashes(['a'], () => '<script type="application/ld+json">{}</script>')).toEqual([]);
});

it('paints the browser bar in the page colour of every theme', () => {
  const css = readFileSync('src/styles/global.css', 'utf8');
  for (const theme of ['light', 'sepia', 'contrast'] as const) {
    expect(new RegExp(`:root\\[data-theme="${theme}"\\] \\{\\s*--bg: (#\\w+)`).exec(css)?.[1]).toBe(THEME_BG[theme]);
  }
  expect(/:root \{\s*--bg: (#\w+)/.exec(css)?.[1]).toBe(THEME_BG.dark);
});
