/**
 * Quoting a post: the words a reader selected, and a link that opens on them.
 *
 * The link is a text fragment (#:~:text=): the browser finds the words, scrolls to them and
 * marks them; one that does not know it opens the post at its top. A fragment matches the
 * page's own text, so note numbers and the marks on external links end a stretch of words
 * rather than being quoted or asked for.
 */
const NOT_TEXT = '.nref, .note, .visually-hidden, .ext-arrow, .net-hr';
const BLOCK = 'p, li, h2, h3, h4, h5, h6, blockquote, pre, td, th';
const WORD = /[\p{L}\p{N}\p{M}]/u;
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

export interface Quote { text: string; fragment: string }

/** A stretch of uninterrupted text, and the part of it that is selected. */
interface Run { text: string; block: Element | null; from: number; to: number }

function runs(prose: Element, range: Range): Run[] {
  const out: Run[] = [];
  const walk = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT);
  let cut = true;
  for (let node = walk.nextNode() as Text | null; node; node = walk.nextNode() as Text | null) {
    const parent = node.parentElement!;
    if (parent.closest(NOT_TEXT)) { cut = true; continue; }
    const block = parent.closest(BLOCK);
    if (cut || out.at(-1)!.block !== block) out.push({ text: '', block, from: -1, to: -1 });
    cut = false;
    const run = out.at(-1)!;
    if (range.intersectsNode(node)) {
      const from = node === range.startContainer ? range.startOffset : 0;
      const to = node === range.endContainer ? range.endOffset : node.data.length;
      if (to > from) {
        if (run.from < 0) run.from = run.text.length + from;
        run.to = run.text.length + to;
      }
    }
    run.text += node.data;
  }
  return out;
}

const encode = (s: string) => encodeURIComponent(s).replaceAll('-', '%2D');

/** The quote in a selection, or null when there is less than three words of the post in it.
 *  `before` is any text of the page above the prose, where the same words may come first. */
export function quoteOf(prose: Element, range: Range, before = ''): Quote | null {
  const all = runs(prose, range);
  const picked = all.filter((r) => r.from >= 0);
  const first = picked[0], last = picked.at(-1);
  if (!first || !last) return null;
  // Whole words: a fragment only matches between word boundaries.
  if (WORD.test(first.text[first.from] ?? '')) while (first.from > 0 && WORD.test(first.text[first.from - 1]!)) first.from--;
  if (WORD.test(last.text[last.to - 1] ?? '')) while (last.to < last.text.length && WORD.test(last.text[last.to]!)) last.to++;

  let text = '';
  let block: Element | null = null;
  const parts: string[] = [];
  for (const run of picked) {
    const part = run.text.slice(run.from, run.to);
    if (!part.trim()) continue;
    text += text && run.block !== block ? `\n\n${part.trimStart()}` : part;
    block = run.block;
    if (WORD.test(part)) parts.push(clean(part));
  }
  text = text.split('\n\n').map(clean).join('\n\n').trim();
  if (parts.length === 0 || clean(text).split(' ').length < 3) return null;

  const words = parts.flatMap((p) => p.split(' ')).length;
  const start = parts.length === 1 && words <= 12 ? parts[0]! : parts[0]!.split(' ').slice(0, 5).join(' ');
  const end = parts.length === 1 && words <= 12 ? '' : parts.at(-1)!.split(' ').slice(-5).join(' ');
  // The browser stops at the first match. If these words come earlier, say what precedes them.
  const above = clean([before, ...all.slice(0, all.indexOf(first)).map((r) => r.text), first.text.slice(0, first.from)].join(' '));
  const lead = above.toLowerCase().includes(start.toLowerCase())
    ? clean(first.text.slice(0, first.from)).split(' ').slice(-4).join(' ')
    : '';
  return {
    text,
    fragment: `#:~:text=${lead ? `${encode(lead)}-,` : ''}${encode(start)}${end ? `,${encode(end)}` : ''}`,
  };
}

/** The quote as it is pasted: the words, who said them and where. */
export const citation = (text: string, title: string, url: string): string =>
  `«${text.replaceAll('«', '“').replaceAll('»', '”')}»\nDavid Aragort, «${title}»\n${url}`;
