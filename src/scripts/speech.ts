/**
 * Leer en voz alta. Web Speech API only, with a local Spanish voice
 * (es-419 / es-VE first): no network speech services. If there is none,
 * the player opens and explains why it is unavailable. The sentence
 * being read is highlighted with the CSS Custom Highlight API (no DOM
 * changes), or its paragraph as a fallback.
 */
import { reduced } from './motion';

const PREFERRED = ['es-419', 'es-ve', 'es-us', 'es-mx', 'es-co', 'es-ar', 'es-cl', 'es-es'];
const UNSUPPORTED = 'Este navegador no admite la lectura en voz alta.';
const NO_LOCAL_VOICE = 'No hay una voz local en español disponible en este dispositivo.';
const PLAYBACK_ERROR = 'No se pudo reproducir el texto. Intenta de nuevo.';

let activeCleanup: (() => void) | undefined;

function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const local = voices.filter((v) => v.localService && v.lang.toLowerCase().replace('_', '-').startsWith('es'));
  for (const p of PREFERRED) {
    const v = local.find((x) => x.lang.toLowerCase().replace('_', '-') === p);
    if (v) return v;
  }
  return local[0] ?? null;
}

function getSpeechSynthesis(): SpeechSynthesis | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  try { return window.speechSynthesis ?? null; } catch { return null; }
}

function getVoices(synth: SpeechSynthesis): SpeechSynthesisVoice[] {
  try { return synth.getVoices(); } catch { return []; }
}

interface Sentence { block: HTMLElement; start: number; end: number; text: string; chapter: string; }

/** The words of a block as they are heard: no note numbers, arrows or "(abre en otra pestaña)". */
const SILENT = '.nref, .ext-arrow, .visually-hidden';
function spokenNodes(block: HTMLElement): Text[] {
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  const out: Text[] = [];
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    if (!n.parentElement?.closest(SILENT)) out.push(n);
  }
  return out;
}

function splitSentences(block: HTMLElement, chapter: string): Sentence[] {
  const text = spokenNodes(block).map((n) => n.data).join('');
  const out: Sentence[] = [];
  const push = (start: number, end: number) => {
    const t = text.slice(start, end).trim();
    if (t) out.push({ block, start, end, text: t, chapter });
  };
  if ('Segmenter' in Intl) {
    for (const s of new Intl.Segmenter('es', { granularity: 'sentence' }).segment(text)) push(s.index, s.index + s.segment.length);
  } else {
    const re = /[^.!?…]+[.!?…]+["»”’)]*\s*|[^.!?…]+$/g;
    for (let m; (m = re.exec(text)); ) push(m.index, m.index + m[0].length);
  }
  return out;
}

function rangeFor(s: Sentence): Range | null {
  const range = document.createRange();
  let pos = 0;
  let started = false;
  for (const n of spokenNodes(s.block)) {
    const len = n.data.length;
    if (!started && s.start < pos + len) { range.setStart(n, s.start - pos); started = true; }
    if (started && s.end <= pos + len) { range.setEnd(n, s.end - pos); return range; }
    pos += len;
  }
  return null;
}

const RATES = [1, 1.2, 1.5, 0.8];

/** `start` is the button by the title; `player` the bar it opens at the bottom. */
export function initSpeech(start: HTMLButtonElement, player: HTMLElement): void {
  activeCleanup?.();
  activeCleanup = undefined;

  const button = (name: string) => player.querySelector<HTMLButtonElement>(`[data-voz-${name}]`)!;
  const [prev, play, next, rateButton, close] = ['prev', 'play', 'next', 'rate', 'close'].map(button) as
    [HTMLButtonElement, HTMLButtonElement, HTMLButtonElement, HTMLButtonElement, HTMLButtonElement];
  const title = player.querySelector<HTMLElement>('[data-voz-title]')!;
  const count = player.querySelector<HTMLElement>('[data-voz-count]')!;
  const status = player.querySelector<HTMLElement>('[data-voz-status]')!;

  const synth = getSpeechSynthesis();
  const supported = Boolean(synth && typeof SpeechSynthesisUtterance === 'function');
  const canHighlight = typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight === 'function';

  let sentences: Sentence[] = [];
  let voice: SpeechSynthesisVoice | null = null;
  let message = '';
  let index = 0;
  let playing = false;
  let done = false;
  let rate = 1;
  let generation = 0;
  let lit: HTMLElement | null = null;

  /** The whole text in order, headings included, each sentence under its chapter. */
  const collect = () => {
    let chapter = document.querySelector('.post h1')?.textContent ?? '';
    sentences = [...document.querySelectorAll<HTMLElement>('.post .prose > :is(h2, h3, p, blockquote), .post .prose > :is(ul, ol) > li')]
      .flatMap((block) => {
        if (block.tagName === 'H2') chapter = block.textContent ?? '';
        return splitSentences(block, chapter);
      });
  };

  const mark = (sentence: Sentence | null) => {
    lit?.classList.remove('is-speaking');
    lit = null;
    if (canHighlight) CSS.highlights.delete('voz');
    if (!sentence) return;
    const range = canHighlight ? rangeFor(sentence) : null;
    if (range) CSS.highlights.set('voz', new Highlight(range));
    else { sentence.block.classList.add('is-speaking'); lit = sentence.block; }
    // Between the header and the player, or it is brought there.
    const r = (range ?? sentence.block).getBoundingClientRect();
    if (!r.height) return; // the Markdown view is open over the text
    const top = (document.querySelector('.site')?.getBoundingClientRect().bottom ?? 0) + 8;
    if (r.top < top || r.bottom > innerHeight - player.offsetHeight - 24) {
      scrollBy({ top: r.top - Math.max(top, innerHeight * 0.3), behavior: reduced() ? 'auto' : 'smooth' });
    }
  };

  const render = () => {
    const unavailable = !voice;
    for (const b of [prev, play, next, rateButton]) b.hidden = unavailable;
    play.dataset.state = playing ? 'playing' : 'paused';
    play.setAttribute('aria-label', playing ? 'Pausar' : 'Reproducir');
    prev.setAttribute('aria-disabled', String(index === 0));
    next.setAttribute('aria-disabled', String(index >= sentences.length - 1));
    const label = `${String(rate).replace('.', ',')}×`;
    rateButton.textContent = label;
    rateButton.setAttribute('aria-label', `Velocidad ${label}`);
    status.textContent = message || (done ? 'Fin del texto' : '');
    const quiet = Boolean(status.textContent);
    title.textContent = sentences[index]?.chapter ?? '';
    count.textContent = `Frase ${index + 1} de ${sentences.length}`;
    title.hidden = count.hidden = quiet;
  };

  /** Everything queued or being said stops, and its callbacks no longer count. */
  const silence = () => {
    generation += 1;
    synth?.cancel();
  };

  const speak = (i: number) => {
    const sentence = sentences[i];
    if (!synth || !voice) return;
    if (!sentence) {
      playing = false;
      done = true;
      index = 0;
      mark(null);
      render();
      return;
    }
    silence();
    index = i;
    done = false;
    message = '';
    playing = true;
    const current = generation;
    const utterance = new SpeechSynthesisUtterance(sentence.text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = rate;
    utterance.onend = () => { if (current === generation) speak(i + 1); };
    utterance.onerror = () => {
      if (current !== generation) return;
      pause();
      message = PLAYBACK_ERROR;
      render();
    };
    mark(sentence);
    render();
    synth.speak(utterance);
  };

  /** Pausing cancels, and playing says the sentence again from its start: on Android
      speechSynthesis.pause() ends the utterance, so there is nothing to resume. */
  const pause = () => {
    silence();
    playing = false;
    render();
  };

  const toggle = () => (playing ? pause() : speak(index));

  const step = (by: number) => {
    if (!sentences[index + by]) return;
    if (playing) { speak(index + by); return; }
    index += by;
    done = false;
    mark(sentences[index]!);
    render();
  };

  const refreshVoice = () => {
    if (!supported || !synth || playing) return;
    voice = pickVoice(getVoices(synth));
    message = voice ? '' : NO_LOCAL_VOICE;
    render();
  };

  const onStart = () => {
    if (!player.hidden) { if (voice) toggle(); return; }
    if (!sentences.length) collect();
    player.hidden = false;
    refreshVoice();
    speak(index);
    (voice ? play : close).focus({ preventScroll: true });
  };

  const onClose = () => {
    // Focus goes to the text being heard, not back up to the title.
    const block = index > 0 ? sentences[index]?.block : undefined;
    pause();
    mark(null);
    index = 0;
    done = false;
    player.hidden = true;
    if (block) block.tabIndex = -1;
    (block ?? start).focus({ preventScroll: true });
  };

  const onRate = () => {
    rate = RATES[(RATES.indexOf(rate) + 1) % RATES.length]!;
    if (playing) speak(index);
    else render();
  };

  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) refreshVoice();
  };
  let cleanup: () => void;
  const onPageHide = (event: PageTransitionEvent) => {
    pause();
    // Cached pages resume without rerunning initSpeech; keep their listeners.
    if (!event.persisted) cleanup();
  };
  cleanup = () => {
    synth?.removeEventListener('voiceschanged', refreshVoice);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('pageshow', onPageShow);
    if (activeCleanup === cleanup) activeCleanup = undefined;
  };

  start.addEventListener('click', onStart);
  prev.addEventListener('click', () => step(-1));
  play.addEventListener('click', toggle);
  next.addEventListener('click', () => step(1));
  rateButton.addEventListener('click', onRate);
  close.addEventListener('click', onClose);
  if (synth && supported) {
    synth.addEventListener('voiceschanged', refreshVoice);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    activeCleanup = cleanup;
  }

  message = supported ? NO_LOCAL_VOICE : UNSUPPORTED;
  refreshVoice();
  render();
}
