/**
 * The business card. It turns over to show its QR, and the two things a harvester looks
 * for, the address and the contact file, exist only once a person asks for them.
 */
export function initCard(root: HTMLElement): void {
  const flip = root.querySelector<HTMLButtonElement>('[data-flip]')!;
  const hint = root.querySelector<HTMLElement>('[data-hint]')!;
  const [front, back] = [...root.querySelectorAll<HTMLElement>('.face')] as [HTMLElement, HTMLElement];
  const turn = (over: boolean) => {
    root.toggleAttribute('data-over', over);
    flip.setAttribute('aria-pressed', String(over));
    // The side facing away is not there: not to a screen reader, not to the Tab key.
    front.inert = over;
    back.inert = !over;
    hint.textContent = (over ? hint.dataset.back : hint.dataset.front)!;
  };
  turn(false);
  flip.addEventListener('click', () => turn(!root.hasAttribute('data-over')));

  root.querySelector<HTMLButtonElement>('[data-save]')!.addEventListener('click', (e) => {
    const file = `${(e.currentTarget as HTMLElement).dataset.save}.vcf`;
    const a = document.createElement('a');
    a.href = `/${file}`;
    a.download = file;
    a.click();
  });

  // The mail app opens, and the address is written out in case there is none.
  const mail = root.querySelector<HTMLButtonElement>('[data-user]')!;
  mail.addEventListener('click', () => {
    const address = `${mail.dataset.user}@${mail.dataset.host}`;
    mail.querySelector('small')!.textContent = address;
    const a = document.createElement('a');
    a.href = `mailto:${address}`;
    a.click();
  });
}
