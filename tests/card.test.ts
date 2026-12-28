// @vitest-environment happy-dom
import { existsSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { qr } from '../src/assets/qr';
import { card, copy, spelled, vcard, type Lang } from '../src/lib/card';
import { initCard } from '../src/scripts/card';

const caddyfile = readFileSync('Caddyfile', 'utf8');
const page = readFileSync('src/components/BusinessCard.astro', 'utf8');
const langs = Object.keys(copy) as Lang[];
const address = `${card.mail.user}@${card.mail.host}`;

describe.each(langs)('the vCard (%s)', (lang) => {
  const v = vcard(lang);

  it('is a CRLF vCard 3.0 the phone importers read', () => {
    expect(v.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n')).toBe(true);
    expect(v.endsWith('END:VCARD\r\n')).toBe(true);
    expect(v.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('files him under Ateneo Abierto, with every contact on the page', () => {
    for (const line of ['FN:David Aragort', 'N:Aragort;David;;;', 'ORG:Ateneo Abierto', `TITLE:${copy[lang].title}`, `EMAIL;TYPE=INTERNET:${address}`]) {
      expect(v).toContain(`\r\n${line}\r\n`);
    }
    for (const href of [card.linkedin.href, card.signal.href, card.web.href, copy[lang].ateneo]) expect(v).toContain(`URL:${href}\r\n`);
  });
});

describe('the card pages', () => {
  it('is one per language, kept out of search and of the site chrome', () => {
    expect(existsSync('src/pages/card.astro') && existsSync('src/pages/tarjeta.astro')).toBe(true);
    expect(page).toMatch(/<Base [^>]*lang=\{lang\} noindex bare/);
    for (const lang of langs) expect(copy[lang].role).toContain(card.ateneo); // the page links it there
  });

  it('serves the contact files as text/vcard', () => {
    expect(caddyfile).toMatch(/@vcard path \*\.vcf\s+header @vcard Content-Type "text\/vcard; charset=utf-8"/);
  });

  it('carries a QR to itself, with the quiet zone a reader needs', () => {
    for (const lang of langs) expect(`${qr[lang].url}/`).toBe(`${card.web.href}${copy[lang].path}`);
    expect(page).toContain('viewBox={`-4 -4 ${code.size + 8} ${code.size + 8}`}');
  });
});

describe('the address', () => {
  it('is spelled for a person, in each language', () => {
    expect(spelled('en')).toBe('ateneo[at]aragort[dot]com');
    expect(spelled('es')).toBe('ateneo[arroba]aragort[punto]com');
  });

  it('is never whole in the public source, and neither page points at the file that has it', () => {
    for (const file of ['src/lib/card.ts', 'src/components/BusinessCard.astro', 'src/scripts/card.ts']) {
      const source = readFileSync(file, 'utf8');
      expect(source).not.toContain(address);
      expect(source).not.toMatch(/(href|save)="[^"]*\.vcf/);
    }
    expect(page).not.toContain('mailto:');
  });
});

describe('the card in the hand', () => {
  afterEach(() => { vi.restoreAllMocks(); document.body.innerHTML = ''; });
  const build = () => {
    document.body.innerHTML = `<div data-card>
      <div class="face front"></div><div class="face back"></div>
      <button data-flip></button><p data-hint data-front="Mostrar" data-back="Volver"></p>
      <button data-save="david-aragort"></button>
      <button data-user="${card.mail.user}" data-host="${card.mail.host}">Correo<small>${spelled('es')}</small></button></div>`;
    const root = document.querySelector<HTMLElement>('[data-card]')!;
    initCard(root);
    const went: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { went.push(this.getAttribute('href')!); });
    return { root, went };
  };

  it('turns over and back, and only the side facing you is there', () => {
    const { root } = build();
    const [front, back] = [...root.querySelectorAll<HTMLElement>('.face')];
    const flip = root.querySelector<HTMLButtonElement>('[data-flip]')!;
    expect([front!.inert, back!.inert]).toEqual([false, true]);
    flip.click();
    expect([front!.inert, back!.inert]).toEqual([true, false]);
    expect(flip.getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('[data-hint]')!.textContent).toBe('Volver');
    flip.click();
    expect([front!.inert, back!.inert]).toEqual([false, true]);
  });

  it('writes the address and opens the mail app only when asked', () => {
    const { root, went } = build();
    expect(root.innerHTML).not.toContain(address);
    root.querySelector<HTMLButtonElement>('[data-user]')!.click();
    expect(went).toEqual([`mailto:${address}`]);
    expect(root.querySelector('small')!.textContent).toBe(address);
  });

  it('hands over the contact file', () => {
    const { root, went } = build();
    root.querySelector<HTMLButtonElement>('[data-save]')!.click();
    expect(went).toEqual(['/david-aragort.vcf']);
  });
});
