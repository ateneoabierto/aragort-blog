import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const caddy = readFileSync('Caddyfile', 'utf8');
const block = /handle_errors 404 \{([\s\S]*?)\n\t\}/.exec(caddy)?.[1] ?? '';

it('answers a miss with the 404 page instead of redirecting to the landing', () => {
  expect(caddy).not.toMatch(/redir \* \/ 302/);
  expect(block).toMatch(/rewrite \* \/404\.html/);
  expect(block).toMatch(/file_server/);
});

it('does not let a miss inherit the headers of the path it was looking for', () => {
  // A missing /_astro/* would be cached for a year, a missing *.md served as Markdown.
  expect(block).toMatch(/header Content-Type "text\/html; charset=utf-8"/);
  expect(block).toMatch(/header Cache-Control "no-cache"/);
});

it('says so, stays out of the index and lists what is published', () => {
  const page = readFileSync('src/pages/404.astro', 'utf8');
  expect(page).toMatch(/<Lost title="Esta página no existe"/);
  expect(page).toMatch(/<Base [^>]*noindex/);
  expect(readFileSync('src/components/Lost.astro', 'utf8')).toContain('getPosts()');
});

it('keeps the security headers on the error page', () => {
  expect(caddy).toMatch(/\(security\) \{[\s\S]*?Strict-Transport-Security[\s\S]*?import \/etc\/caddy\/csp\.caddy/);
  expect(block).toMatch(/import security/);
});
