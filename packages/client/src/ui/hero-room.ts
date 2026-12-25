import type { HeroRoom } from '../theatre/view.ts';
import { element, isShallow, safeArea } from './dom.ts';
import { roomAbove } from './room.ts';

export function heroRoom(): HeroRoom | null {
  if (document.body.dataset['screen'] !== 'home') return null;
  const { innerWidth: width, innerHeight: height } = window;
  const text = [...element('home').children].find((child) => child.clientHeight > 0)!;
  const room = isShallow() ? { x: width / 4, y: height / 2, width: width / 2, height } : roomAbove(text.getBoundingClientRect().top, width, safeArea().top);
  return { ...room, screen: { width, height } };
}
