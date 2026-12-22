export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

export function setText(target: HTMLElement, value: string): void {
  if (target.textContent !== value) target.textContent = value;
}
