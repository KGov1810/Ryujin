export type Element = 'fire' | 'water' | 'lightning' | 'stone' | 'leaf' | 'wind' | 'ice' | 'venom' | 'iron' | 'moon' | 'coral' | 'magma' | 'storm' | 'shadow' | 'spirit' | 'mercury' | 'comet' | 'soul' | 'sun' | 'void';

const LIFE = 480;
const SPREAD = 200;
const TILES = 36;
const REACH = 34;
const SVG = 'http://www.w3.org/2000/svg';
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

const curved = 'M0 0C-3 -12 3 -23 17 -29C11 -20 11 -10 15 0Z';
const branched = 'M0 0C-2 -9 0 -15 4 -20L0 -27L8 -22C10 -26 14 -29 19 -30C15 -25 13 -21 13 -17L20 -19L13 -12C12 -8 13 -4 14 0Z';
const jagged = 'M0 0L-1 -12L5 -20L3 -29L10 -22L18 -31L15 -18L10 -11L14 0Z';

let current: HTMLElement | null = null;
let source: HTMLButtonElement | null = null;
let timer = 0;

function draw(parent: SVGElement, className: string, path: string, delay = 0): SVGPathElement {
  const shape = document.createElementNS(SVG, 'path');
  shape.setAttribute('class', className);
  shape.setAttribute('d', path);
  shape.style.animationDelay = `${Math.round(delay)}ms`;
  parent.append(shape);
  return shape;
}

function drawScales(svg: SVGElement, width: number, height: number, at: { x: number; y: number }): void {
  const size = Math.max(16, Math.sqrt((width * height) / TILES));
  const far = Math.hypot(Math.max(at.x, width - at.x), Math.max(at.y, height - at.y));
  const half = size / 2;
  for (let row = 0, y = 0; y < height; row++, y += size * 0.8) {
    for (let x = row % 2 ? 0 : half; x < width + half; x += size) {
      const path = `M${x - half} ${y}Q${x - half} ${y + size * 0.75} ${x} ${y + size}Q${x + half} ${y + size * 0.75} ${x + half} ${y}Z`;
      draw(svg, 'rouse-scale', path, (Math.hypot(x - at.x, y + half - at.y) / far) * SPREAD);
    }
  }
}

function around(width: number, height: number, radius: number, step: number, visit: (x: number, y: number, outX: number, outY: number) => void): void {
  const bend = (x: number, y: number, outX: number, outY: number): void => {
    const [middleX, middleY] = [Math.min(Math.max(x, radius), width - radius), Math.min(Math.max(y, radius), height - radius)];
    const far = Math.hypot(x - middleX, y - middleY);
    if (x === middleX || y === middleY) return visit(x, y, outX, outY);
    const [towardX, towardY] = [(x - middleX) / far, (y - middleY) / far];
    visit(middleX + towardX * radius, middleY + towardY * radius, towardX, towardY);
  };
  const across = Math.max(2, Math.round(width / step));
  const down = Math.max(1, Math.round(height / step));
  for (let i = 0; i < across; i++) {
    bend(((i + 0.5) * width) / across, 0, 0, -1);
    bend(((i + 0.5) * width) / across, height, 0, 1);
  }
  for (let i = 0; i < down; i++) {
    bend(0, ((i + 0.5) * height) / down, -1, 0);
    bend(width, ((i + 0.5) * height) / down, 1, 0);
  }
}

function drawFlames(svg: SVGElement, width: number, height: number, radius: number): void {
  around(width, height, radius, 13, (x, y, outX, outY) => {
    const long = (outY > 0 ? 8 : 13) + Math.random() * 13;
    const lean = (Math.random() - 0.5) * 12;
    const tip = [x + outX * long * 0.8 - outY * lean, y + outY * long + outX * lean - Math.abs(outX) * long * 0.7];
    const [sideX, sideY] = [-outY * 9, outX * 9];
    const path = (share: number) => `M${x - sideX * share} ${y - sideY * share}Q${x + outX * long * 0.6 * share} ${y + outY * long * 0.6 * share} ${x + (tip[0]! - x) * share} ${y + (tip[1]! - y) * share}Q${x + sideX * share} ${y + sideY * share} ${x + sideX * share} ${y + sideY * share}Z`;
    const delay = Math.random() * 90;
    draw(svg, 'rouse-burst', path(1), delay);
    draw(svg, 'rouse-burst is-core', path(0.55), delay);
  });
}

function drawRibbons(svg: SVGElement, width: number, height: number, radius: number): void {
  const wave = (from: number, y: number, side: number, swing: number) => {
    const step = (width + 28) / 4;
    let path = `M${from} ${y}`;
    for (let i = 0; i < 4; i++) path += `q${(side * step) / 2} ${i % 2 ? swing : -swing} ${side * step} 0`;
    return path;
  };
  const ribbons = [wave(-14, -3, 1, 20), wave(width + 14, height + 3, -1, 18), wave(-14, height + 5, 1, 12), wave(width + 14, -5, -1, 12)];
  ribbons.forEach((path, i) => draw(svg, i < 2 ? 'rouse-line' : 'rouse-line is-core', path, i * 25).setAttribute('pathLength', '1'));
  around(width, height, radius, 40, (x, y, outX, outY) => {
    const [r, far] = [2 + Math.random() * 3, 9 + Math.random() * 12];
    draw(svg, 'rouse-burst is-core', `M${x + outX * far - r} ${y + outY * far}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`, Math.random() * 120);
  });
}

function drawBolts(svg: SVGElement, width: number, height: number, radius: number): void {
  around(width, height, radius, 34, (x, y, outX, outY) => {
    let path = `M${x} ${y}`;
    for (let i = 1; i <= 3; i++) {
      const slip = (i % 2 ? 1 : -1) * (4 + Math.random() * 5);
      path += `L${x + outX * i * 8 - outY * slip} ${y + outY * i * 8 + outX * slip}`;
    }
    const delay = Math.random() * 110;
    draw(svg, 'rouse-line', path, delay).setAttribute('pathLength', '1');
    draw(svg, 'rouse-line is-core', path, delay).setAttribute('pathLength', '1');
  });
  around(width, height, radius, 70, (x, y, outX, outY) => {
    const [cx, cy, r] = [x + outX * 15 - outY * 13, y + outY * 15 + outX * 13, 4 + Math.random() * 3];
    draw(svg, 'rouse-burst is-core', `M${cx} ${cy - r * 1.7}L${cx + r} ${cy}L${cx} ${cy + r * 1.7}L${cx - r} ${cy}Z`, Math.random() * 120);
  });
}

function drawShards(svg: SVGElement, width: number, height: number, radius: number): void {
  around(width, height, radius, 15, (x, y, outX, outY) => {
    const [long, half, slip] = [9 + Math.random() * 14, 3 + Math.random() * 4, (Math.random() - 0.5) * 9];
    const tip = [x + outX * long - outY * slip, y + outY * long + outX * slip];
    draw(svg, Math.random() < 0.35 ? 'rouse-burst is-core' : 'rouse-burst', `M${x + outY * half} ${y - outX * half}L${tip[0]} ${tip[1]}L${x - outY * half} ${y + outX * half}Z`, Math.random() * 100);
  });
}

interface Awakening {
  fringe: (svg: SVGElement, width: number, height: number, radius: number) => void;
  horn: string;
}

const awakenings: Record<Element, Awakening> = {
  fire: { fringe: drawFlames, horn: curved },
  water: { fringe: drawRibbons, horn: branched },
  lightning: { fringe: drawBolts, horn: jagged },
  stone: { fringe: drawShards, horn: curved },
  leaf: { fringe: drawFlames, horn: branched },
  wind: { fringe: drawRibbons, horn: curved },
  ice: { fringe: drawShards, horn: jagged },
  venom: { fringe: drawRibbons, horn: curved },
  iron: { fringe: drawShards, horn: curved },
  moon: { fringe: drawRibbons, horn: curved },
  coral: { fringe: drawRibbons, horn: branched },
  magma: { fringe: drawFlames, horn: curved },
  storm: { fringe: drawBolts, horn: jagged },
  shadow: { fringe: drawShards, horn: curved },
  spirit: { fringe: drawFlames, horn: branched },
  mercury: { fringe: drawRibbons, horn: curved },
  comet: { fringe: drawFlames, horn: branched },
  soul: { fringe: drawFlames, horn: curved },
  sun: { fringe: drawShards, horn: curved },
  void: { fringe: drawRibbons, horn: curved },
};

function drawHorns(svg: SVGElement, element: Element, width: number, height: number, radius: number): void {
  const size = Math.min(1, Math.max(0.6, height / 90));
  const inset = radius * 0.3;
  const slope = Math.max(0, radius - 12.5 * size - inset);
  const drop = radius - Math.sqrt(radius ** 2 - slope ** 2);
  for (const side of [1, -1]) {
    const place = document.createElementNS(SVG, 'g');
    place.setAttribute('transform', `translate(${width / 2 + side * (width / 2 - 20 * size - inset)} ${2 + drop}) scale(${side * size} ${size})`);
    svg.append(place);
    draw(place, 'rouse-horn', awakenings[element].horn);
  }
}

function hush(): void {
  window.clearTimeout(timer);
  current?.remove();
  current = source = null;
}

function yieldPlace(): void {
  if (source?.getClientRects().length === 0) hush();
}

export function rouse(button: HTMLButtonElement, at?: { x: number; y: number }): void {
  const { left, top, width, height } = button.getBoundingClientRect();
  if (width === 0) return;
  hush();
  const { borderRadius } = getComputedStyle(button);
  const radius = Math.min(parseFloat(borderRadius), width / 2, height / 2);
  const element = (button.closest<HTMLElement>('[data-element]')?.dataset['element'] ?? 'fire') as Element;
  const overlay = document.createElement('div');
  overlay.className = 'rouse';
  overlay.dataset['element'] = element;
  overlay.setAttribute('aria-hidden', 'true');
  Object.assign(overlay.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, borderRadius });
  if (!calm.matches) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', `${-REACH} ${-REACH} ${width + REACH * 2} ${height + REACH * 2}`);
    awakenings[element].fringe(svg, width, height, radius);
    drawHorns(svg, element, width, height, radius);
    const skin = document.createElement('div');
    skin.className = 'rouse-skin';
    const scales = document.createElementNS(SVG, 'svg');
    scales.setAttribute('viewBox', `0 0 ${width} ${height}`);
    drawScales(scales, width, height, at ? { x: at.x - left, y: at.y - top } : { x: width / 2, y: height / 2 });
    skin.append(scales);
    overlay.append(svg, skin);
  }
  document.body.append(overlay);
  current = overlay;
  source = button;
  timer = window.setTimeout(hush, LIFE);
}

export function watchButtons(root: HTMLElement): void {
  const buttonOf = ({ target }: Event) => {
    const button = target instanceof Element ? target.closest('button') : null;
    return button && !button.disabled && !button.closest('dialog') ? button : null;
  };
  const options = { capture: true, passive: true };
  root.addEventListener('pointerdown', (event) => {
    const button = buttonOf(event);
    if (button) rouse(button, { x: event.clientX, y: event.clientY });
  }, options);
  root.addEventListener('pointercancel', hush, options);
  root.addEventListener('click', (event) => {
    const button = event.detail === 0 ? buttonOf(event) : null;
    if (button) rouse(button);
  }, options);
  root.addEventListener('click', yieldPlace);
  new MutationObserver(hush).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
}
