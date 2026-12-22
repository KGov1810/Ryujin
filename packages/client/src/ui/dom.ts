export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

export const isShallow = (): boolean => window.matchMedia('(orientation: landscape) and (max-height: 520px)').matches;

export function setText(target: HTMLElement, value: string): void {
  if (target.textContent !== value) target.textContent = value;
}
