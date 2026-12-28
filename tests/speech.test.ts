// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initSpeech } from '../src/scripts/speech';

type MockSpeech = EventTarget & {
  getVoices: ReturnType<typeof vi.fn>;
  speak: ReturnType<typeof vi.fn>;
  cancel: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
  resume: ReturnType<typeof vi.fn>;
};

const localVoice = (lang = 'es-419', name = 'Voz local'): SpeechSynthesisVoice => ({
  lang,
  name,
  localService: true,
  default: false,
  voiceURI: name,
});

const remoteVoice = (lang = 'es-ES', name = 'Voz remota'): SpeechSynthesisVoice => ({
  ...localVoice(lang, name),
  localService: false,
});

function createSpeech(voices: () => SpeechSynthesisVoice[]): MockSpeech {
  return Object.assign(new EventTarget(), {
    getVoices: vi.fn(voices),
    speak: vi.fn(),
    cancel: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
  });
}

// happy-dom aliases PageTransitionEvent to Event and drops its init options.
function pageTransition(type: 'pagehide' | 'pageshow', persisted: boolean): Event {
  const event = new Event(type);
  Object.defineProperty(event, 'persisted', { value: persisted });
  return event;
}

const PROSE = '<p>Primera oración. Segunda oración.</p>';

function mountSpeech(prose = PROSE) {
  document.body.innerHTML = `
    <article class="post">
      <h1>El título</h1>
      <button type="button" data-escuchar>Escuchar</button>
      <div class="prose">${prose}</div>
      <section data-voz hidden>
        <p><b data-voz-title></b><span data-voz-count></span><span data-voz-status role="status"></span></p>
        <button type="button" data-voz-prev></button>
        <button type="button" data-voz-play></button>
        <button type="button" data-voz-next></button>
        <button type="button" data-voz-rate></button>
        <button type="button" data-voz-close></button>
      </section>
    </article>`;
  const button = (name: string) => document.querySelector<HTMLButtonElement>(`[data-voz-${name}]`)!;
  return {
    start: document.querySelector<HTMLButtonElement>('[data-escuchar]')!,
    player: document.querySelector<HTMLElement>('[data-voz]')!,
    prev: button('prev'), play: button('play'), next: button('next'), rate: button('rate'), close: button('close'),
    title: document.querySelector<HTMLElement>('[data-voz-title]')!,
    count: document.querySelector<HTMLElement>('[data-voz-count]')!,
    status: document.querySelector<HTMLElement>('[data-voz-status]')!,
  };
}

const NO_VOICE = 'No hay una voz local en español disponible en este dispositivo.';

beforeEach(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })));
  vi.stubGlobal('CSS', {});
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    text: string;
    constructor(text: string) { this.text = text; }
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('read aloud availability', () => {
  it('explains when the browser does not support speech synthesis', () => {
    const m = mountSpeech();
    vi.stubGlobal('speechSynthesis', undefined);
    initSpeech(m.start, m.player);
    expect(m.player.hidden).toBe(true);

    m.start.click();

    expect(m.player.hidden).toBe(false);
    expect(m.play.hidden).toBe(true);
    expect(m.close.hidden).toBe(false);
    expect(document.activeElement).toBe(m.close);
    expect(m.status.textContent).toBe('Este navegador no admite la lectura en voz alta.');
  });

  it.each([
    { name: 'no voice', voices: [] },
    { name: 'only a remote Spanish voice', voices: [remoteVoice()] },
  ])('explains and stays silent with $name', ({ voices }) => {
    const m = mountSpeech();
    const synth = createSpeech(() => voices);
    vi.stubGlobal('speechSynthesis', synth);
    initSpeech(m.start, m.player);
    m.start.click();

    expect(m.play.hidden).toBe(true);
    expect(m.status.textContent).toBe(NO_VOICE);
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it('offers playback when a local Spanish voice arrives late', () => {
    const m = mountSpeech();
    let voices: SpeechSynthesisVoice[] = [];
    const synth = createSpeech(() => voices);
    vi.stubGlobal('speechSynthesis', synth);
    initSpeech(m.start, m.player);
    m.start.click();

    voices = [localVoice()];
    synth.dispatchEvent(new Event('voiceschanged'));

    expect(m.play.hidden).toBe(false);
    expect(m.status.textContent).toBe('');
    m.play.click();
    expect(synth.speak.mock.calls[0][0].voice).toBe(voices[0]);
  });
});

function listening(prose?: string) {
  const m = mountSpeech(prose);
  const voice = localVoice();
  const synth = createSpeech(() => [voice]);
  vi.stubGlobal('speechSynthesis', synth);
  initSpeech(m.start, m.player);
  m.start.click();
  const spoken = () => synth.speak.mock.calls.map(([u]) => u.text as string);
  const last = () => synth.speak.mock.calls.at(-1)![0];
  return { ...m, synth, voice, spoken, last };
}

const NOTED = `
  <p>La introducción.</p>
  <h2>El cable</h2>
  <p>Llegó el ALBA-1,<a class="nref" href="#nota-1">1</a> que permite más. Lea <a href="#">esto<span class="ext-arrow">↗</span><span class="visually-hidden"> (abre en otra pestaña)</span></a>.</p>
  <aside class="note"><p id="nota-1"><span class="n">1</span> Una nota.</p></aside>`;

describe('what the voice reads', () => {
  it('reads headings, and skips note numbers, notes and link decoration', () => {
    const m = listening(NOTED);
    for (let i = 0; i < 3; i++) m.last().onend();
    expect(m.spoken()).toEqual(['La introducción.', 'El cable', 'Llegó el ALBA-1, que permite más.', 'Lea esto.']);
  });

  it('names the chapter being heard, and the title before the first', () => {
    const m = listening(NOTED);
    expect(m.title.textContent).toBe('El título');
    expect(m.count.textContent).toBe('Frase 1 de 4');
    m.last().onend();
    expect(m.title.textContent).toBe('El cable');
    expect(m.count.textContent).toBe('Frase 2 de 4');
  });
});

describe('read aloud player', () => {
  it('starts at once, opens the player and moves focus to it', () => {
    const m = listening();
    expect(m.player.hidden).toBe(false);
    expect(m.spoken()).toEqual(['Primera oración.']);
    expect(m.play.getAttribute('aria-label')).toBe('Pausar');
    expect(document.activeElement).toBe(m.play);
    expect(document.querySelector('.prose p')!.classList.contains('is-speaking')).toBe(true);
  });

  it('pauses by cancelling and says the sentence again, since Android cannot resume', () => {
    const m = listening();
    const first = m.last();
    m.play.click();
    expect(m.synth.pause).not.toHaveBeenCalled();
    expect(m.play.getAttribute('aria-label')).toBe('Reproducir');
    // What an engine reports for a cancelled utterance is neither the end nor an error.
    first.onend();
    first.onerror(new Event('error'));
    expect(m.status.textContent).toBe('');

    m.play.click();
    expect(m.spoken()).toEqual(['Primera oración.', 'Primera oración.']);
    expect(m.play.getAttribute('aria-label')).toBe('Pausar');
  });

  it('moves a sentence at a time, and stops at both ends', () => {
    const m = listening();
    expect(m.prev.getAttribute('aria-disabled')).toBe('true');
    m.prev.click();
    m.next.click();
    m.next.click();
    m.prev.click();
    expect(m.spoken()).toEqual(['Primera oración.', 'Segunda oración.', 'Primera oración.']);

    m.play.click();
    m.next.click();
    expect(m.synth.speak).toHaveBeenCalledTimes(3);
    expect(m.count.textContent).toBe('Frase 2 de 2');
  });

  it('cycles the speed and says the current sentence at it', () => {
    const m = listening();
    m.rate.click();
    expect(m.rate.textContent).toBe('1,2×');
    expect(m.last().rate).toBe(1.2);
    expect(m.last().voice).toBe(m.voice);
    m.rate.click();
    m.rate.click();
    expect(m.last().rate).toBe(0.8);
    m.rate.click();
    expect(m.rate.textContent).toBe('1×');
  });

  it('announces an error and lets the reader retry', () => {
    const m = listening();
    m.last().onerror(new Event('error'));
    expect(m.status.textContent).toBe('No se pudo reproducir el texto. Intenta de nuevo.');
    expect(m.play.getAttribute('aria-label')).toBe('Reproducir');
    m.play.click();
    expect(m.status.textContent).toBe('');
    expect(m.synth.speak).toHaveBeenCalledTimes(2);
  });

  it('says when the text is over, and starts again from the top', () => {
    const m = listening();
    m.last().onend();
    m.last().onend();
    expect(m.synth.speak).toHaveBeenCalledTimes(2);
    expect(m.status.textContent).toBe('Fin del texto');
    expect(document.querySelector('.is-speaking')).toBeNull();
    m.play.click();
    expect(m.spoken().at(-1)).toBe('Primera oración.');
  });

  it('closes silently, with focus on the text being heard', () => {
    const m = listening();
    m.next.click();
    const utterance = m.last();
    m.close.click();
    expect(m.player.hidden).toBe(true);
    expect(document.querySelector('.is-speaking')).toBeNull();
    expect(document.activeElement).toBe(document.querySelector('.prose p'));
    utterance.onend();
    expect(m.synth.speak).toHaveBeenCalledTimes(2);
  });

  it('does not swap the voice while it is speaking', () => {
    const m = listening();
    m.synth.getVoices.mockReturnValue([localVoice('es-ES', 'Otra voz')]);
    m.synth.dispatchEvent(new Event('voiceschanged'));
    m.next.click();
    expect(m.last().voice).toBe(m.voice);
  });
});

describe('read aloud across page exits', () => {
  it('stops on exit, and a stale callback says nothing', () => {
    const m = listening();
    window.dispatchEvent(pageTransition('pagehide', false));
    expect(m.play.getAttribute('aria-label')).toBe('Reproducir');
    m.last().onend();
    expect(m.synth.speak).toHaveBeenCalledTimes(1);
    // The listeners went with the page.
    m.synth.getVoices.mockReturnValue([]);
    m.synth.dispatchEvent(new Event('voiceschanged'));
    expect(m.play.hidden).toBe(false);
  });

  it('stops on every exit after being restored from the page cache', () => {
    const m = listening();
    for (let visit = 1; visit <= 3; visit++) {
      window.dispatchEvent(pageTransition('pagehide', true));
      m.last().onend();
      expect(m.synth.speak).toHaveBeenCalledTimes(visit);
      window.dispatchEvent(pageTransition('pageshow', true));
      m.play.click();
    }
  });

  it.each([
    { before: [], after: [localVoice()], hidden: false },
    { before: [localVoice()], after: [remoteVoice()], hidden: true },
  ])('refreshes voices that changed while cached (unavailable: $hidden)', ({ before, after, hidden }) => {
    const m = mountSpeech();
    let voices: SpeechSynthesisVoice[] = before;
    vi.stubGlobal('speechSynthesis', createSpeech(() => voices));
    initSpeech(m.start, m.player);
    window.dispatchEvent(pageTransition('pagehide', true));
    voices = after;
    // The page was frozen; do not rely on receiving a voiceschanged event.
    window.dispatchEvent(pageTransition('pageshow', true));
    expect(m.play.hidden).toBe(hidden);
    expect(m.status.textContent).toBe(hidden ? NO_VOICE : '');
  });
});
