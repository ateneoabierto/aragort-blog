// @vitest-environment happy-dom
import { globSync, readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { HELLO, spelled } from '../src/lib/mail';
import { initMail } from '../src/scripts/mail';

afterEach(() => { vi.restoreAllMocks(); document.body.innerHTML = ''; });

it('spells an address for a person, in the page\'s language', () => {
  expect(spelled(HELLO).join('')).toBe('hola[arroba]aragort[punto]com');
  expect(spelled(HELLO, 'en').join('')).toBe('hola[at]aragort[dot]com');
});

it('is never whole in the public source of the site', () => {
  const found = globSync('src/**/*.{astro,ts,css,md}').filter((file) => /[\w.+-]+@aragort\.com/.test(readFileSync(file, 'utf8')));
  expect(found).toEqual([]);
});

it.each([
  ['the address itself', '<dd><button data-user="hola" data-host="aragort.com"><span data-address>hola[arroba]</span></button></dd>'],
  ['a label beside it', '<p><button data-user="hola" data-host="aragort.com">Escríbeme</button> <span data-address>hola[arroba]</span></p>'],
])('writes it out and opens the mail app when pressed: %s', (_, html) => {
  document.body.innerHTML = html;
  const went: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { went.push(this.href); });
  initMail();
  document.querySelector<HTMLElement>('button')!.click();
  expect(went).toContain('mailto:hola@aragort.com');
  expect(document.querySelector('[data-address]')!.textContent).toBe('hola@aragort.com');
});
