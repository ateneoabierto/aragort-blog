/**
 * One listener for every address on the page (lib/mail.ts). A tap puts the address together,
 * writes it out in case there is no mail app, and opens the one there is.
 */
export function initMail(): void {
  document.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-user]');
    if (!button) return;
    const address = `${button.dataset.user}@${button.dataset.host}`;
    const shown = button.querySelector('[data-address]') ?? button.parentElement!.querySelector('[data-address]');
    if (shown) shown.textContent = address;
    const a = document.createElement('a');
    a.href = `mailto:${address}`;
    a.click();
  });
}
