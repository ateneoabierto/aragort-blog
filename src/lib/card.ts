/*
 * The virtual business card: one source for its two pages (/card in English, /tarjeta in
 * Spanish) and the vCard each hands out, so they can never disagree.
 */
export type Lang = 'en' | 'es';

export const card = {
  given: 'David',
  family: 'Aragort',
  /** In two pieces, here and in the page: address harvesters read public source and HTML. */
  mail: { user: 'ateneo', host: 'aragort.com' },
  signal: { name: 'david.212', href: 'https://signal.me/#eu/HYYZw08LbQ7QK7askiGHW5_ufvdwcJZOQe0gYAGOHQNReaYiDqdGFJpYKP6TMxZJ' },
  linkedin: { name: 'davidaragort', href: 'https://www.linkedin.com/in/davidaragort' },
  web: { name: 'aragort.com', href: 'https://aragort.com' },
  ateneo: 'Ateneo Abierto',
} as const;

/** What changes with the language. `file` is the vCard's name without its extension. */
export const copy = {
  en: {
    path: '/card/', file: 'david-aragort', ateneo: 'https://ateneo-abierto.org/funders',
    role: 'Digital security specialist, digital rights advocate and Ateneo Abierto founder',
    title: 'Founder', work: 'Digital security specialist and digital rights advocate',
    page: 'Card', save: 'Save contact', turn: 'Show the QR code', front: 'Tap the card to show its QR code', back: 'Tap to turn it back',
    scan: 'Scan me', email: 'Email', site: 'Website', spelled: ['[at]', '[dot]'], home: 'David Aragort, home page',
  },
  es: {
    path: '/tarjeta/', file: 'david-aragort-es', ateneo: 'https://ateneo-abierto.org',
    role: 'Especialista en seguridad digital, defensor de derechos digitales y fundador de Ateneo Abierto',
    title: 'Fundador', work: 'Especialista en seguridad digital y defensor de derechos digitales',
    page: 'Tarjeta', save: 'Guardar contacto', turn: 'Mostrar el código QR', front: 'Toca la tarjeta para mostrar su QR', back: 'Toca para volver',
    scan: 'Escanéame', email: 'Correo', site: 'Sitio web', spelled: ['[arroba]', '[punto]'], home: 'David Aragort, portada',
  },
} as const;

/** The address as a person reads it and a harvester does not: "ateneo[at]aragort[dot]com". */
export const spelled = (lang: Lang): string => {
  const [at, dot] = copy[lang].spelled;
  return `${card.mail.user}${at}${card.mail.host.replaceAll('.', dot)}`;
};

/** RFC 6350 text escaping: backslash, comma, semicolon and newline. */
const esc = (s: string) => s.replace(/[\\,;]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');

/**
 * vCard 3.0, not 4.0: it is the version both the iOS and Android contact importers read
 * without complaint. The item.X-ABLabel pairs name each link in Apple Contacts. This is the
 * one place with the whole address, or the saved contact would be useless; no page links it.
 */
export function vcard(lang: Lang = 'en'): string {
  const { given, family, mail, signal, linkedin, web, ateneo } = card;
  const t = copy[lang];
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${esc(family)};${esc(given)};;;`,
    `FN:${esc(`${given} ${family}`)}`,
    `ORG:${esc(ateneo)}`,
    `TITLE:${esc(t.title)}`,
    `EMAIL;TYPE=INTERNET:${mail.user}@${mail.host}`,
    `item1.URL:${web.href}`,
    'item1.X-ABLabel:Web',
    `item2.URL:${linkedin.href}`,
    'item2.X-ABLabel:LinkedIn',
    `item3.URL:${signal.href}`,
    'item3.X-ABLabel:Signal',
    `item4.URL:${t.ateneo}`,
    `item4.X-ABLabel:${esc(ateneo)}`,
    `NOTE:${esc(`${t.work}. Signal: ${signal.name}`)}`,
    'END:VCARD',
    '',
  ].join('\r\n');
}
