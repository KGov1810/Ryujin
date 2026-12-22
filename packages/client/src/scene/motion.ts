const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

export const isCalm = (): boolean => calm.matches;
