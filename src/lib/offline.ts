/**
 * What the service worker keeps (src/sw/sw.js), worked out from the built site: the pages, the newest
 * posts, the scripts and styles those pages load, the fonts of the default settings and the
 * card's contact files.
 * Not kept: the raw .md, the OG images, the feeds and the typefaces nobody has picked.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AstroIntegration } from 'astro';

/** Older posts are read from the network: a whole archive is too much to put on a phone unasked. */
export const POSTS_KEPT = 20;
const PAGES = ['/', '/sobre-mi/', '/card/', '/tarjeta/', '/sin-conexion/'];
const EXTRA = ['/favicon.svg', '/fonts/geist.woff2', '/fonts/geist-italic.woff2', '/fonts/geist-mono.woff2'];

/** Every file to keep, by its path on the site, with the SHA-256 of its bytes. */
export function keptFiles(dist: string): Record<string, string> {
  const fileOf = (path: string) => join(dist, path.endsWith('/') ? `${path}index.html` : path);
  const landing = readFileSync(fileOf('/'), 'utf8');
  const posts = [...new Set([...landing.matchAll(/href="(\/escritos\/[^"/]+\/)"/g)].map((m) => m[1]!))].slice(0, POSTS_KEPT);
  const contacts = readdirSync(dist).filter((f) => f.endsWith('.vcf')).map((f) => `/${f}`);
  const found = new Set([...PAGES, ...posts, ...EXTRA, ...contacts].filter((p) => existsSync(fileOf(p))));
  // What a page loads, and what that loads in turn. Sets grow while they are walked.
  for (const path of found) {
    if (!/(\/|\.js|\.css)$/.test(path)) continue;
    const text = readFileSync(fileOf(path), 'utf8');
    const refs = [...text.matchAll(/["'(](\/_astro\/[^"')?#]+)/g), ...text.matchAll(/["']\.\/([^"'/]+\.js)["']/g)];
    for (const [, ref] of refs) {
      const p = ref!.startsWith('/') ? ref! : `/_astro/${ref}`;
      if (existsSync(fileOf(p))) found.add(p);
    }
  }
  return Object.fromEntries([...found].sort().map((p) => [p, createHash('sha256').update(readFileSync(fileOf(p))).digest('hex')]));
}

/** The worker with its list written in. The version is the list's own hash. */
export function worker(source: string, files: Record<string, string>): string {
  const list = JSON.stringify(files);
  const version = createHash('sha256').update(list).digest('hex').slice(0, 12);
  return source
    .replace('/* @files */ {}', () => list)
    .replace("/* @version */ ''", () => JSON.stringify(version));
}

export default function offline(): AstroIntegration {
  return {
    name: 'offline',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const files = keptFiles(dir.pathname);
        writeFileSync(new URL('sw.js', dir), worker(readFileSync('src/sw/sw.js', 'utf8'), files));
        logger.info(`sw.js keeps ${Object.keys(files).length} files`);
      },
    },
  };
}
