import { createHash, webcrypto } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it } from 'vitest';
import { directionScript } from '../src/lib/direction';
import { keptFiles, POSTS_KEPT, worker } from '../src/lib/offline';

const source = readFileSync('src/sw/sw.js', 'utf8');
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

describe('what is kept', () => {
  const dist = mkdtempSync(join(tmpdir(), 'dist-'));
  const put = (path: string, text: string) => { mkdirSync(dirname(join(dist, path)), { recursive: true }); writeFileSync(join(dist, path), text); };
  const posts = Array.from({ length: POSTS_KEPT + 3 }, (_, i) => `p${i}`);
  put('index.html', `<link href="/_astro/a.css"><script src="/_astro/m.js"></script>${posts.map((p) => `<a href="/escritos/${p}/">`).join('')}<a href="/escritos/p0.md">`);
  for (const p of posts) put(`escritos/${p}/index.html`, p);
  put('sin-conexion/index.html', 'x');
  put('_astro/a.css', 'a{}');
  put('_astro/m.js', 'import"./n.js"');
  put('_astro/n.js', '1');
  put('_astro/unused.js', '1');
  put('escritos/p0.md', 'md');
  put('fonts/geist.woff2', 'f');
  put('fonts/newsreader.woff2', 'f');
  put('someone.vcf', 'v');
  const files = keptFiles(dist);

  it('is the pages, the newest posts and what they load, down to imported scripts', () => {
    expect(files).toHaveProperty('/');
    expect(files['/_astro/n.js']).toBe(sha('1'));
    expect(files).toHaveProperty('/_astro/a.css');
    expect(files).toHaveProperty('/fonts/geist.woff2');
    expect(files).toHaveProperty('/someone.vcf');
    expect(Object.keys(files).filter((f) => f.startsWith('/escritos/'))).toHaveLength(POSTS_KEPT);
    expect(files).not.toHaveProperty(`/escritos/p${POSTS_KEPT}/`);
  });

  it('leaves out what nobody asked for', () => {
    for (const f of ['/_astro/unused.js', '/escritos/p0.md', '/fonts/newsreader.woff2']) expect(files).not.toHaveProperty(f);
  });

  it('is written into the worker, with a version that changes with it', () => {
    const a = worker(source, files), b = worker(source, { ...files, '/': 'other' });
    const version = (s: string) => /const VERSION = "(\w+)"/.exec(s)?.[1];
    expect(version(a)).toMatch(/^\w{12}$/);
    expect(version(a)).not.toBe(version(b));
  });
});

/** The worker run against a stand-in for the browser's caches and network. */
describe('the worker', () => {
  const O = 'https://x.test';
  let stores: Map<string, Map<string, Response>>;
  let net: (path: string) => Response | Promise<Response>;
  let asked: string[];

  const run = (files: Record<string, string>) => {
    const on: Record<string, (e: unknown) => void> = {};
    const open = async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const m = stores.get(name)!;
      return { match: async (p: string) => m.get(p)?.clone(), put: async (p: string, r: Response) => { m.set(p, r); } };
    };
    const self = { location: { origin: O }, navigator: {}, clients: { claim: async () => {} }, skipWaiting: async () => {}, addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; } };
    runInNewContext(worker(source, files), {
      self, URL, Response, Uint8Array, Error, JSON, Object, Promise, crypto: webcrypto,
      setTimeout: (f: () => void) => setTimeout(f, 20), // LIMIT, without the wait
      caches: { open, keys: async () => [...stores.keys()], delete: async (k: string) => stores.delete(k) },
      fetch: async (r: string | { url: string }) => { const path = typeof r === 'string' ? r : new URL(r.url).pathname; asked.push(path); return net(path); },
    });
    const fire = (type: string) => { let p: Promise<unknown> = Promise.resolve(); on[type]!({ waitUntil: (x: Promise<unknown>) => { p = x; } }); return p; };
    const get = async (path: string, init: Record<string, string> = {}) => {
      let p: Promise<Response> | undefined;
      on.fetch!({ request: { method: 'GET', mode: 'navigate', cache: 'default', referrer: '', url: O + path, ...init }, respondWith: (x: Promise<Response>) => { p = x; } });
      return p && (await p).text();
    };
    return { start: async () => { await fire('install'); await fire('activate'); }, get };
  };
  const site = (pages: Record<string, string>) => Object.fromEntries(Object.entries(pages).map(([p, t]) => [p, sha(t)]));
  const v1 = { '/': 'uno', '/a/': 'texto', '/sin-conexion/': 'sin señal' };
  const serve = (pages: Record<string, string>) => (p: string) => (p in pages ? new Response(pages[p]) : new Response('404', { status: 404 }));
  const inside = { referrer: `${O}/` };

  beforeEach(() => { stores = new Map(); asked = []; net = serve(v1); });

  it('opens a page of the site from the copy, without asking the network', async () => {
    const sw = run(site(v1));
    await sw.start();
    asked = [];
    expect(await sw.get('/a/', inside)).toBe('texto');
    expect(asked).toEqual([]);
  });

  it('asks the network first on arrival and on reload', async () => {
    const sw = run(site(v1));
    await sw.start();
    net = serve({ ...v1, '/': 'dos' });
    expect(await sw.get('/')).toBe('dos');
    expect(await sw.get('/', { ...inside, cache: 'no-cache' })).toBe('dos');
  });

  it('falls back to the copy with a slow network, a failing server or no signal', async () => {
    const sw = run(site(v1));
    await sw.start();
    net = () => new Promise(() => {});
    expect(await sw.get('/')).toBe('uno');
    net = () => new Response('mal', { status: 502 });
    expect(await sw.get('/')).toBe('uno');
    net = () => { throw new Error('offline'); };
    expect(await sw.get('/?utm=x')).toBe('uno');
    expect(await sw.get('/a')).toBe('texto');
    expect(await sw.get('/nada/')).toBe('sin señal');
  });

  it('downloads only what changed, and drops the old copy', async () => {
    await run(site(v1)).start();
    const v2 = { ...v1, '/a/': 'corregido' };
    net = serve(v2);
    asked = [];
    const sw = run(site(v2));
    await sw.start();
    expect(asked).toEqual(['/a/']);
    expect(await sw.get('/a/', inside)).toBe('corregido');
    expect([...stores.keys()].filter((k) => k.startsWith('sitio-'))).toHaveLength(1);
  });

  it('keeps nothing that is not what was built, and leaves the old copy alone', async () => {
    const old = run(site(v1));
    await old.start();
    net = () => new Response('<h1>Acepta las condiciones del wifi</h1>');
    await expect(run(site({ ...v1, '/a/': 'nuevo' })).start()).rejects.toThrow('not kept');
    expect(await old.get('/a/', inside)).toBe('texto');
    expect([...stores.keys()]).toHaveLength(1);
  });

  it('leaves other sites and other kinds of request alone', async () => {
    const sw = run(site(v1));
    expect(await sw.get('/rss.xml', { mode: 'cors' })).toBeUndefined();
    expect(await sw.get('/a/', { method: 'POST' })).toBeUndefined();
  });
});

describe('the direction of a move', () => {
  const reveal = (path: string, activation?: object, ios = false) => {
    let on: ((e: unknown) => void) | undefined;
    const types = new Set<string>();
    let skipped = false;
    const navigation = activation && { activation };
    runInNewContext(directionScript(), { self: { navigation }, navigation, location: { pathname: path }, CSS: { supports: () => ios }, addEventListener: (_: string, f: (e: unknown) => void) => { on = f; } });
    on!({ viewTransition: null });
    on!({ viewTransition: { types, ready: Promise.resolve(), skipTransition: () => { skipped = true; } } });
    return skipped ? 'none' : types.has('back') ? 'back' : 'forward';
  };
  const move = (navigationType: string, from: number, to: number) => ({ navigationType, from: { index: from }, entry: { index: to } });

  it('goes forward into a text and back out of it', () => {
    expect(reveal('/escritos/a/', move('push', 0, 1))).toBe('forward');
    expect(reveal('/', move('push', 1, 2))).toBe('back');
    expect(reveal('/', undefined)).toBe('back');
  });

  it('follows the history when the browser moves through it', () => {
    expect(reveal('/escritos/a/', move('traverse', 2, 1))).toBe('back');
    expect(reveal('/', move('traverse', 0, 1))).toBe('forward');
  });

  it('stays out of the way of the swipe on an iPhone', () => {
    expect(reveal('/', move('traverse', 1, 0), true)).toBe('none');
    expect(reveal('/', move('push', 1, 2), true)).toBe('back');
  });
});

it('turns the transition on from the page itself, never from the stylesheet', () => {
  expect(readFileSync('src/layouts/Base.astro', 'utf8')).toMatch(/<style is:inline>@view-transition\{navigation:auto\}<\/style>\s*<title>/);
  expect(readFileSync('src/styles/global.css', 'utf8')).not.toMatch(/@view-transition\s*\{/);
});

it('is never served stale itself', () => {
  expect(readFileSync('Caddyfile', 'utf8')).toMatch(/@worker path \/sw\.js\s+header @worker Cache-Control "no-cache"/);
});
