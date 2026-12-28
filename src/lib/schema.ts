/**
 * What a search engine reads: who writes, what each page is and when it was written
 * (schema.org, as JSON-LD). Only what the pages already say. No address: harvesters read it too.
 */
import { LICENCE } from './licence';
import { WHO } from './site';

const SITE = 'https://aragort.com/';
const ID = `${SITE}#david`;
export const SITE_NAME = 'David Aragort';

const person = {
  '@type': 'Person',
  '@id': ID,
  name: SITE_NAME,
  url: `${SITE}sobre-mi/`,
  description: WHO,
  sameAs: ['https://github.com/dvd117', 'https://www.linkedin.com/in/davidaragort'],
};

export const website = (description: string) => ({
  '@type': 'WebSite', name: SITE_NAME, url: SITE, inLanguage: 'es', description, author: person,
});

export const profile = () => ({ '@type': 'ProfilePage', url: `${SITE}sobre-mi/`, inLanguage: 'es', mainEntity: person });

export const article = (post: { title: string; slug: string; date: string; description?: string }, edited: string | null) => ({
  '@type': 'BlogPosting',
  headline: post.title,
  ...(post.description && { description: post.description }),
  url: `${SITE}escritos/${post.slug}/`,
  image: `${SITE}og/${post.slug}.png`,
  datePublished: post.date,
  dateModified: edited ?? post.date,
  inLanguage: 'es',
  license: LICENCE.url,
  author: person,
});

/** For a <script>: "<" is written as an escape, so no text can close the tag. */
export const jsonLd = (data: object): string =>
  JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c');
