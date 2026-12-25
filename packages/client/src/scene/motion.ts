const preference = typeof window === 'undefined' ? null : window.matchMedia('(prefers-reduced-motion: reduce)');
let told: boolean | null = null;

export const isCalm = (): boolean => told ?? preference?.matches ?? false;

export function tellCalm(calm: boolean): void {
  told = calm;
}
