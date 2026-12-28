import type { APIRoute, GetStaticPaths } from 'astro';
import { card, copy, type Lang } from '../../lib/card';
import { renderOgImage } from '../../lib/og';

/** What a chat shows when the business card is shared: /og/card.png and /og/tarjeta.png. */
export const getStaticPaths = (() =>
  (Object.keys(copy) as Lang[]).map((lang) => ({ params: { card: copy[lang].path.replaceAll('/', '') }, props: { role: copy[lang].role } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) =>
  new Response(await renderOgImage(`${card.given} ${card.family}`, props.role as string), { headers: { 'Content-Type': 'image/png' } });
