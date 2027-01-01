const BOUNCE = 400;
const READING = 600;
const NEARBY = 24;

interface Tap {
  at: number;
  x: number;
  y: number;
  button: Element | null;
}

const isMarked = (button: Element | null, mark: 'return' | 'is-armed'): boolean => button?.classList.contains(mark) ?? false;

function isStray(button: Element | null, last: Tap): boolean {
  if (!button) return false;
  if (button === last.button) return isMarked(button, 'is-armed');
  return !(isMarked(button, 'return') && isMarked(last.button, 'return'));
}

export function ignoreStrayTaps(root: HTMLElement): void {
  let last: Tap = { at: -Infinity, x: 0, y: 0, button: null };
  root.addEventListener('click', (event) => {
    const { timeStamp: at, clientX: x, clientY: y, detail, target } = event;
    if (detail === 0) return;
    const button = (target as Element).closest('button, summary');
    const isRepeated = at - last.at < (isMarked(button, 'is-armed') ? READING : BOUNCE) && Math.hypot(x - last.x, y - last.y) < NEARBY;
    const isIgnored = isRepeated && isStray(button, last);
    last = { at, x, y, button: isIgnored ? last.button : button };
    if (!isIgnored) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true });
}
