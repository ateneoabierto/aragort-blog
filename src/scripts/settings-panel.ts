import {
  DEFAULTS,
  LEGACY_THEME_KEY,
  parseSettings,
  SCHEMA,
  serializeSettings,
  SIZE_PERCENT,
  STORAGE_KEY,
  THEME_BG,
  toAttributes,
  type Key,
  type Settings,
} from '../lib/settings';

let teardown: (() => void) | undefined;

export function initSettingsPanel(): void {
  teardown?.();
  teardown = undefined;

  const root = document.documentElement;
  const btn = document.querySelector<HTMLButtonElement>('[data-ajustes-open]');
  const panel = document.getElementById('ajustes');
  const title = document.getElementById('ajustes-title');
  if (!panel) return;

  const load = (): Settings => {
    try {
      return parseSettings(localStorage.getItem(STORAGE_KEY), localStorage.getItem(LEGACY_THEME_KEY));
    } catch {
      return { ...DEFAULTS };
    }
  };
  let state = load();

  const save = () => {
    try { localStorage.setItem(STORAGE_KEY, serializeSettings(state)); } catch { /* private mode */ }
    try { localStorage.removeItem(LEGACY_THEME_KEY); } catch { /* private mode */ }
  };

  /** The size a stepper button leads to, if there is one. */
  const stepped = (button: Element) =>
    SCHEMA.size.values[SCHEMA.size.values.indexOf(state.size) + Number((button as HTMLElement).dataset.sizeStep)];

  const sync = () => {
    panel.querySelectorAll<HTMLInputElement>('input[data-key]').forEach((input) => {
      input.checked = state[input.dataset.key as Key] === input.value;
    });
    const percent = panel.querySelector('[data-size-value]');
    if (percent) percent.textContent = `${SIZE_PERCENT[state.size]} %`;
    // aria-disabled, not disabled: the button keeps focus when it reaches its limit.
    panel.querySelectorAll('[data-size-step]').forEach((b) => b.setAttribute('aria-disabled', String(!stepped(b))));
  };

  const apply = () => {
    for (const [attr, value] of Object.entries(toAttributes(state))) {
      if (value === null) root.removeAttribute(attr);
      else root.setAttribute(attr, value);
    }
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
      m.content = THEME_BG[state.theme === 'system' ? (m.media.startsWith('not') ? 'dark' : 'light') : state.theme];
    });
    sync();
    document.dispatchEvent(new CustomEvent('ajustes:change'));
  };

  const onChange = (event: Event) => {
    const input = event.target as HTMLInputElement;
    const key = input.dataset.key as Key | undefined;
    if (!key) return;
    const value = input.type === 'checkbox'
      ? (input.checked ? input.value : DEFAULTS[key])
      : input.value;
    state = { ...state, [key]: value } as Settings;
    save();
    apply();
  };

  const onStep = (event: Event) => {
    const button = (event.target as Element).closest('[data-size-step]');
    const size = button && stepped(button);
    if (!size) return;
    state = { ...state, size };
    save();
    apply();
  };

  const open = () => {
    if (!btn) return;
    panel.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    title?.focus();
  };
  const hide = () => {
    panel.hidden = true;
    btn?.setAttribute('aria-expanded', 'false');
  };
  const close = () => {
    if (!btn || panel.hidden) return;
    hide();
    btn.focus();
  };
  const onKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') close();
  };
  const onToggle = () => (panel.hidden ? open() : close());
  const onReset = () => {
    state = { ...DEFAULTS };
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* private mode */ }
    try { localStorage.removeItem(LEGACY_THEME_KEY); } catch { /* private mode */ }
    apply();
  };

  panel.addEventListener('change', onChange);
  panel.addEventListener('click', onStep);
  document.addEventListener('nota:open', hide); // one panel at the bottom at a time
  btn?.addEventListener('click', onToggle);
  const closeButton = panel.querySelector('[data-ajustes-close]');
  closeButton?.addEventListener('click', close);
  const resetButton = panel.querySelector('[data-ajustes-reset]');
  resetButton?.addEventListener('click', onReset);
  document.addEventListener('keydown', onKeydown);

  sync();

  teardown = () => {
    panel.removeEventListener('change', onChange);
    panel.removeEventListener('click', onStep);
    document.removeEventListener('nota:open', hide);
    btn?.removeEventListener('click', onToggle);
    closeButton?.removeEventListener('click', close);
    resetButton?.removeEventListener('click', onReset);
    document.removeEventListener('keydown', onKeydown);
  };
}
