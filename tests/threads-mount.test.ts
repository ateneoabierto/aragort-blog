// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { mountThreads } from '../src/scripts/threads';

function build() {
  document.body.innerHTML = `
    <article class="post">
      <div class="post-grid">
        <div class="prose">
          <p>Texto<a class="nref" href="#nota-1" id="ref-1">1</a>.</p>
          <aside class="note"><p id="nota-1"><span class="n">1</span> La nota.</p></aside>
        </div>
      </div>
    </article>`;
  return {
    article: document.querySelector<HTMLElement>('.post')!,
    grid: document.querySelector<HTMLElement>('.post-grid')!,
    marker: document.querySelector<HTMLAnchorElement>('.nref')!,
    note: document.querySelector<HTMLElement>('.note')!,
  };
}

function stubEnv(desktop = false) {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: desktop, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  vi.stubGlobal('innerHeight', 800);
}

function buildTwoNotes() {
  document.body.innerHTML = `
    <article class="post">
      <div class="post-grid">
        <div class="prose">
          <p id="p-1">Texto<a class="nref" href="#nota-1">1</a>.</p>
          <aside class="note"><p id="nota-1"><span class="n">1</span> La primera nota.</p></aside>
          <p id="p-2">Más texto<a class="nref" href="#nota-2">2</a>.</p>
          <aside class="note"><p id="nota-2"><span class="n">2</span> La segunda nota.</p></aside>
        </div>
      </div>
    </article>`;
  return {
    article: document.querySelector<HTMLElement>('.post')!,
    prose: document.querySelector<HTMLElement>('.prose')!,
    first: document.querySelector<HTMLElement>('.note')!,
    second: document.querySelectorAll<HTMLElement>('.note')[1]!,
    paragraphs: [...document.querySelectorAll<HTMLElement>('.prose > p')],
  };
}

function rect(x: number, y: number, width: number, height: number): DOMRect {
  return { x, y, left: x, top: y, right: x + width, bottom: y + height, width, height, toJSON: () => ({}) } as DOMRect;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

it('removes the thread svg it appended when disposed', () => {
  stubEnv();
  const { article, grid } = build();

  const dispose = mountThreads(article);
  expect(grid.querySelector('svg.thread')).not.toBeNull();

  dispose();
  expect(grid.querySelector('svg.thread')).toBeNull();
});

const panel = () => document.querySelector<HTMLElement>('.nota-panel')!;
const click = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

it('opens a note in the bottom panel, and gives focus back to its number', () => {
  stubEnv();
  const { article, marker } = build();
  const dispose = mountThreads(article);
  expect(panel().hidden).toBe(true);

  click(marker);
  expect(panel().hidden).toBe(false);
  expect(panel().querySelector('.nota-n')!.textContent).toBe('Nota 1 de 1');
  expect(panel().querySelector('.nota-body')!.textContent!.trim()).toBe('La nota.');
  expect(marker.getAttribute('aria-expanded')).toBe('true');
  expect(document.activeElement).toBe(panel().querySelector('.nota-n'));

  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(panel().hidden).toBe(true);
  expect(marker.hasAttribute('aria-expanded')).toBe(false);
  expect(document.activeElement).toBe(marker);
  dispose();
});

it('walks the notes from the panel and stops at the ends', () => {
  stubEnv();
  const { article } = buildTwoNotes();
  const dispose = mountThreads(article);
  const [first, second] = [...article.querySelectorAll('.nref')];
  const [prev, next] = [...panel().querySelectorAll('.nota-step')];

  click(first!);
  click(prev!);
  expect(panel().querySelector('.nota-n')!.textContent).toBe('Nota 1 de 2');
  click(next!);
  expect(panel().querySelector('.nota-n')!.textContent).toBe('Nota 2 de 2');
  expect(panel().querySelector('.nota-body')!.textContent!.trim()).toBe('La segunda nota.');
  expect(first!.classList.contains('is-active')).toBe(false);
  expect(second!.classList.contains('is-active')).toBe(true);
  expect(next!.getAttribute('aria-disabled')).toBe('true');
  dispose();
});

it('closes on a tap outside, and on a second tap on the number', () => {
  stubEnv();
  const { article, marker } = build();
  const dispose = mountThreads(article);
  click(marker);
  click(article.querySelector('.prose p')!);
  expect(panel().hidden).toBe(true);
  click(marker);
  click(marker);
  expect(panel().hidden).toBe(true);
  dispose();
});

it('leaves the panel shut where the notes are in the margin', () => {
  stubEnv(true);
  const { article, marker, note } = build();
  Object.defineProperty(SVGElement.prototype, 'getTotalLength', { configurable: true, value: () => 10 });
  const dispose = mountThreads(article);
  click(marker);
  expect(panel().hidden).toBe(true);
  expect(note.classList.contains('is-lit')).toBe(true);
  dispose();
});

it('lists every note after the text, each number leading back to its place', () => {
  stubEnv();
  document.body.innerHTML = `
    <article class="post"><div class="post-grid"><div class="prose">
      <p>Uno<a class="nref" href="#nota-1" id="ref-a">1</a> y dos<a class="nref" href="#nota-2" id="ref-b">2</a>, y otra vez<a class="nref" href="#nota-1" id="ref-c">1</a>.</p>
      <aside class="note"><p id="nota-1"><span class="n">1</span> Primera.</p><p>Sigue.</p><p id="nota-2"><span class="n">2</span> Segunda.</p></aside>
    </div></div></article>`;
  const dispose = mountThreads(document.querySelector<HTMLElement>('.post')!);
  const list = document.querySelector<HTMLDetailsElement>('.prose + .refs')!;

  expect(list.open).toBe(false);
  expect(list.querySelector('summary')!.textContent).toBe('Notas (2)');
  expect([...list.querySelectorAll('li')].map((li) => [...li.querySelectorAll('p')].map((p) => p.textContent!.trim())))
    .toEqual([['Primera.', 'Sigue.'], ['Segunda.']]);
  expect([...list.querySelectorAll('a.n')].map((a) => a.getAttribute('href'))).toEqual(['#ref-a', '#ref-b']);
  expect(document.querySelectorAll('[id="nota-1"]')).toHaveLength(1);

  dispose();
  expect(document.querySelector('.refs, .nota-panel')).toBeNull();
});

it('stops opening notes from their marker once disposed', () => {
  stubEnv();
  const { article, marker } = build();
  mountThreads(article)();
  click(marker);
  expect(document.querySelector('.nota-panel')).toBeNull();
  expect(marker.hasAttribute('aria-expanded')).toBe(false);
});

it('reads its markers from the root it is given', () => {
  stubEnv();
  const { grid } = build();
  const detached = document.createElement('div');

  const dispose = mountThreads(detached);

  expect(grid.querySelector('svg.thread')).toBeNull();
  dispose();
});

it('lets desktop notes hang below their citing paragraphs and pushes colliding notes down', () => {
  stubEnv(true);
  const { article, prose, first, second, paragraphs } = buildTwoNotes();
  first.style.marginTop = '4px';
  second.style.marginTop = '4px';

  vi.spyOn(prose, 'getBoundingClientRect').mockReturnValue(rect(100, 100, 500, 110));
  vi.spyOn(paragraphs[0]!, 'getBoundingClientRect').mockReturnValue(rect(100, 120, 200, 40));
  vi.spyOn(paragraphs[1]!, 'getBoundingClientRect').mockReturnValue(rect(100, 160, 200, 30));
  vi.spyOn(first, 'getBoundingClientRect').mockImplementation(() => rect(400, 100 + (parseFloat(first.style.top) || 0) + 4, 100, 80));
  vi.spyOn(second, 'getBoundingClientRect').mockImplementation(() => rect(400, 100 + (parseFloat(second.style.top) || 0) + 4, 100, 100));

  const dispose = mountThreads(article);

  expect(first.style.top).toBe('20px');
  expect(second.style.top).toBe('116px');
  expect(prose.style.getPropertyValue('--note-tail')).toBe('110px');

  dispose();
});
