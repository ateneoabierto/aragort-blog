/**
 * The local copy of the site. Written to /sw.js by src/lib/offline.ts, which fills in what
 * to keep: each file with the SHA-256 of its bytes.
 *
 * - Moving inside the site opens the kept copy at once: no request, no wait.
 * - Arriving from outside (a link, the address bar, a reload) asks the network first, so a
 *   new post is there on arrival, and falls back to the copy after LIMIT or with no signal.
 * - A new build is a new list. The browser finds it on any visit, this file downloads only
 *   what changed, and the next page opened comes from it. Pages and the styles they need
 *   change together or not at all.
 * - Nothing is kept unless its bytes are the ones that were built: a login page on a shared
 *   network, or a check from the CDN, answers "200 OK" too.
 */
const FILES = /* @files */ {};
const VERSION = /* @version */ '';
const CACHE = `sitio-${VERSION}`;
const FONTS = 'fuentes';
const OFFLINE = '/sin-conexion/';
const LIST = '/.lista';
const LIMIT = 1500;

const sha = async (bytes) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function keep(cache, path, older, had) {
  const same = had[path] === FILES[path] && await older.match(path);
  if (same) return cache.put(path, same);
  // The browser may already hold a hashed asset; a page is always asked for again.
  const res = await fetch(path, { cache: path.startsWith('/_astro/') || path.startsWith('/fonts/') ? 'default' : 'no-cache' });
  if (!res.ok || await sha(await res.clone().arrayBuffer()) !== FILES[path]) throw new Error(`not kept: ${path}`);
  return cache.put(path, res);
}

async function install() {
  const old = (await caches.keys()).find((k) => k.startsWith('sitio-') && k !== CACHE);
  const older = old && await caches.open(old);
  const had = older ? await (await older.match(LIST))?.json() ?? {} : {};
  const cache = await caches.open(CACHE);
  // With the phone's data saver on, only what is needed to say there is no signal: the
  // rest is kept as it is opened.
  const saving = self.navigator.connection?.saveData;
  const paths = Object.keys(FILES).filter((p) => !saving || had[p] || p === OFFLINE || p.startsWith('/_astro/') || p.startsWith('/fonts/'));
  try {
    await Promise.all(paths.map((p) => keep(cache, p, older, had)));
  } catch (e) {
    await caches.delete(CACHE);
    throw e;
  }
  await cache.put(LIST, new Response(JSON.stringify(Object.fromEntries(paths.map((p) => [p, FILES[p]])))));
  await self.skipWaiting();
}

async function activate() {
  for (const k of await caches.keys()) if (k.startsWith('sitio-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
}

/** The network's answer, or an error once `ms` have passed. */
const within = (answer, ms) => new Promise((ok, no) => { answer.then(ok, no); setTimeout(() => no(new Error('slow')), ms); });

async function page(request) {
  const { pathname } = new URL(request.url);
  const cache = await caches.open(CACHE);
  const kept = await cache.match(pathname);
  const inside = request.referrer.startsWith(`${self.location.origin}/`);
  if (kept && (request.cache === 'force-cache' || (inside && request.cache === 'default'))) return kept;
  try {
    const answer = fetch(request, { cache: 'no-cache' });
    const res = await (kept ? within(answer, LIMIT) : answer);
    return kept && res.status >= 500 ? kept : res;
  } catch {
    return kept ?? await cache.match(`${pathname}/`) ?? await cache.match(OFFLINE) ?? Response.error();
  }
}

async function file(request, path) {
  const kept = await (await caches.open(CACHE)).match(path) ?? await (await caches.open(FONTS)).match(path);
  if (kept) return kept;
  const res = await fetch(request);
  // The typefaces a reader picks in Ajustes: kept from then on, under a name that never changes.
  if (res.ok && path.startsWith('/fonts/')) { const copy = res.clone(); await (await caches.open(FONTS)).put(path, copy); }
  return res;
}

self.addEventListener('install', (e) => e.waitUntil(install()));
self.addEventListener('activate', (e) => e.waitUntil(activate()));
self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') e.respondWith(page(request));
  else if (url.pathname in FILES || url.pathname.startsWith('/fonts/')) e.respondWith(file(request, url.pathname));
});
