/**
 * Addresses kept from harvesters, which read public source and HTML. Each is held in two
 * pieces and spelled out on the page; a tap puts it together (scripts/mail.ts).
 */
export interface Mail { user: string; host: string }

export const HELLO: Mail = { user: 'hola', host: 'aragort.com' };

const WORDS = { es: ['[arroba]', '[punto]'], en: ['[at]', '[dot]'] } as const;

/** "hola[arroba]", "aragort[punto]com": as a person reads it, in the two halves it may break into. */
export function spelled({ user, host }: Mail, lang: keyof typeof WORDS = 'es'): [string, string] {
  const [at, dot] = WORDS[lang];
  return [`${user}${at}`, host.replaceAll('.', dot)];
}
