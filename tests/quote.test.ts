// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { citation, quoteOf } from '../src/lib/quote';

let prose: HTMLElement;
beforeEach(() => {
  document.body.innerHTML = `<div class="prose">
    <p id="a">La primera frase del texto-base habla de internet, y sigue.</p>
    <p id="b">Los archivos<sup><a class="nref" href="#n1">1</a></sup> que controlo son míos, y lo serán mientras yo quiera conservarlos en una carpeta propia.</p>
    <aside class="note"><p id="n1">Una nota al margen.</p></aside>
    <p id="c">Otra vez: la primera frase del texto-base habla de internet, y termina.</p>
  </div>`;
  prose = document.querySelector('.prose')!;
});

const select = (a: string, from: string, b: string, to: string) => {
  const find = (id: string, needle: string): [Node, number] => {
    const walk = document.createTreeWalker(document.getElementById(id)!, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const i = (n as Text).data.indexOf(needle);
      if (i >= 0) return [n, i];
    }
    throw new Error(needle);
  };
  const range = document.createRange();
  const [s, i] = find(a, from), [e, j] = find(b, to);
  range.setStart(s, i);
  range.setEnd(e, j + to.length);
  return range;
};

describe('quoting', () => {
  it('takes whole words, however the selection was drawn', () => {
    const q = quoteOf(prose, select('a', 'mera frase', 'a', 'del tex'))!;
    expect(q.text).toBe('primera frase del texto');
    expect(q.fragment).toBe('#:~:text=primera%20frase%20del%20texto');
  });

  it('leaves note numbers and notes out, and never asks the link to match across them', () => {
    const q = quoteOf(prose, select('b', 'Los', 'c', 'Otra vez'))!;
    expect(q.text).toBe('Los archivos que controlo son míos, y lo serán mientras yo quiera conservarlos en una carpeta propia.\n\nOtra vez');
    expect(q.fragment).toBe('#:~:text=Los%20archivos,Otra%20vez');
  });

  it('says what comes before when the same words appear earlier', () => {
    const q = quoteOf(prose, select('c', 'la primera', 'c', 'internet'))!;
    expect(q.fragment).toBe('#:~:text=Otra%20vez%3A-,la%20primera%20frase%20del%20texto%2Dbase%20habla%20de%20internet');
  });

  it('gives a long stretch as its first and last words', () => {
    const q = quoteOf(prose, select('b', 'que controlo', 'b', 'propia'))!;
    expect(q.fragment).toBe('#:~:text=que%20controlo%20son%20m%C3%ADos%2C%20y,conservarlos%20en%20una%20carpeta%20propia');
  });

  it('is not offered for a word or two', () => {
    expect(quoteOf(prose, select('a', 'primera', 'a', 'frase'))).toBeNull();
  });

  it('is pasted with who said it and where', () => {
    expect(citation('Dijo «no» y ya', 'Título', 'https://x/')).toBe('«Dijo “no” y ya»\nDavid Aragort, «Título»\nhttps://x/');
  });
});

it('keeps every way of taking the text hidden until the browser can do it', () => {
  const page = readFileSync('src/pages/escritos/[slug].astro', 'utf8');
  const acts = [...page.matchAll(/<button [^>]*data-act="(\w+)"[^>]*>/g)];
  expect(acts.map((m) => m[1])).toEqual(['share', 'link', 'pdf']);
  for (const [tag] of acts) expect(tag).toContain(' hidden');
});

it('prints the notes and drops the site around the text', () => {
  const post = readFileSync('src/styles/post.css', 'utf8');
  const print = post.slice(post.lastIndexOf('@media print'));
  expect(print).toMatch(/\.end-sec[^{]*\{ display: none !important/);
  expect(print).not.toMatch(/\.refs \{[^}]*display: none/);
  expect(readFileSync('src/scripts/share.ts', 'utf8')).toContain("'beforeprint'");
});
