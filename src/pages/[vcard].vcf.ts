import type { APIRoute, GetStaticPaths } from 'astro';
import { copy, vcard, type Lang } from '../lib/card';

export const getStaticPaths = (() =>
  (Object.keys(copy) as Lang[]).map((lang) => ({ params: { vcard: copy[lang].file }, props: { lang } }))) satisfies GetStaticPaths;

// Caddy sets the served Content-Type by extension (Caddyfile, @vcard).
export const GET: APIRoute = ({ props }) =>
  new Response(vcard(props.lang as Lang), { headers: { 'Content-Type': 'text/vcard; charset=utf-8' } });
