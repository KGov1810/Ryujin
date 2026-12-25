export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

export const isShallow = (): boolean => window.matchMedia('(orientation: landscape) and (max-height: 520px)').matches;

export const isInstalled = (): boolean => ('standalone' in navigator && navigator.standalone === true) || window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;

export function safeArea(): { top: number; bottom: number } {
  const style = getComputedStyle(document.documentElement);
  const read = (side: string): number => Number.parseFloat(style.getPropertyValue(`--safe-${side}`)) || 0;
  return { top: read('top'), bottom: read('bottom') };
}

export function createButton(className: string, choose: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.addEventListener('click', choose);
  return button;
}

export const typeset = (text: string): string => text.replace(/ (?=[%:;!?»])/g, '\u00a0').replaceAll('« ', '«\u00a0');

export function setText(target: HTMLElement, value: string): void {
  const text = typeset(value);
  if (target.textContent !== text) target.textContent = text;
}

export function setLabel(target: HTMLElement, value: string): void {
  if (target.getAttribute('aria-label') !== value) target.setAttribute('aria-label', value);
}

export function setVariable(target: HTMLElement, name: string, value: string): void {
  if (target.style.getPropertyValue(name) !== value) target.style.setProperty(name, value);
}
