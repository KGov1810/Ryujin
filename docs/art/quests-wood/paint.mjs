import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const icons = 'packages/client/src/icons/';
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 3 });
const save = (name, address) => writeFileSync(`${icons}${name}.webp`, Buffer.from(address.split(',')[1], 'base64'));
const encode = (address, quality) => page.evaluate(async ([uri, q]) => {
  const image = new Image();
  image.src = uri;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext('2d').drawImage(image, 0, 0);
  return canvas.toDataURL('image/webp', q);
}, [address, quality]);

const paintCedar = () => {
  const W = 820, H = 1640, P = 16, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), d = g.createImageData(W, H);
  const hash = (x, y, s) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const noise = (x, y, py, s) => { const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), m = (k) => ((k % py) + py) % py; const q = (i, j) => hash(X + i, m(Y + j), s); return (q(0, 0) * (1 - u) + q(1, 0) * u) * (1 - v) + (q(0, 1) * (1 - u) + q(1, 1) * u) * v; };
  const knots = [[0.9, 0.17, 13], [0.07, 0.43, 10], [0.95, 0.7, 11], [0.05, 0.9, 12]].map(([x, y, r]) => [x * W, y * H, r]);
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), light = [190, 136, 84], mid = [164, 110, 64], dark = [104, 62, 33], knot = [46, 22, 12];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let bend = 0, hole = 0, ring = 0;
    for (const [kx, ky, r] of knots) { let dy = y - ky; if (dy > H / 2) dy -= H; if (dy < -H / 2) dy += H; const q = Math.hypot((x - kx) / 1.9, dy); bend += Math.sign(dy) * r * 2.1 * Math.exp(-((q / (r * 3)) ** 2)); hole = Math.max(hole, 1 - q / r); ring = Math.max(ring, q < r * 1.5 ? 0.5 + 0.5 * Math.cos(q * 1.7) : 0); }
    const yy = y - bend + 34 * (noise(x / 420, y / H * 12, 12, 1) - 0.5) + 10 * (noise(x / 150, y / H * 40, 40, 2) - 0.5);
    const t = yy / H * 58 + 2.2 * noise(x / 900, ((yy / H) % 1 + 1) % 1 * 9, 9, 3), f = t - Math.floor(t);
    const id = ((Math.floor(t) % 58) + 58) % 58, soft = 0.3 + 0.7 * hash(id, 7, 4);
    const line = Math.exp(-(((f - 0.86) / 0.09) ** 2)) * soft, late = Math.max(0, (f - 0.35) / 0.65) * 0.42 * soft;
    const fibre = noise(x / 46, y / H * 700, 700, 5) - 0.5, cloud = noise(x / 330, y / H * 8, 8, 6);
    let k = mix(light, mid, Math.min(1, cloud * 0.85 + late)); k = mix(k, dark, Math.min(0.75, line * 0.62)); k = k.map((v) => v + fibre * 15);
    if (hole > 0) k = mix(k, knot, Math.min(1, hole * 1.7) * (0.6 + 0.4 * ring));
    const grey = Math.max(0, noise(x / 260 + 9, y / H * 10, 10, 21) - 0.5) * 1.1, rub = Math.max(0, noise(x / 190 + 40, y / H * 22, 22, 22) - 0.56) * 1.5, grime = Math.max(0, noise(x / 120 + 80, y / H * 26, 26, 23) - 0.62) * 1.4, grit = noise(x / 3, y / H * 820, 820, 24);
    k = mix(k, [158, 130, 102], grey); k = mix(k, [214, 164, 108], rub * (0.5 + 0.5 * fibre * 2)); k = mix(k, [70, 38, 20], Math.min(0.42, grime * (0.6 + 0.5 * grit)));
    const i = (y * W + x) * 4; d.data[i] = k[0]; d.data[i + 1] = k[1]; d.data[i + 2] = k[2]; d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  let seed = 11; const r = () => { seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ (seed >>> 13), 3266489917); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
  const wrap = (y, draw) => { for (const o of [-H, 0, H]) { g.save(); g.translate(0, y + o); draw(); g.restore(); } };
  g.lineCap = 'round'; g.lineJoin = 'round';
  const crack = (x, y, len, thick) => { const n = 14, pts = []; let dy = 0; for (let i = 0; i <= n; i++) { dy += (r() - 0.5) * 5; pts.push([x + len * i / n, dy, thick * Math.sin(Math.PI * Math.min(1, (i + 0.4) / n)) ** 0.7 * (0.65 + r() * 0.5)]); }
    const shape = (o, grow) => { g.beginPath(); pts.forEach(([a, b, t], i) => g[i ? 'lineTo' : 'moveTo'](a, b - t * grow + o)); [...pts].reverse().forEach(([a, b, t]) => g.lineTo(a, b + t * grow + o)); g.closePath(); g.fill(); };
    wrap(y, () => { g.fillStyle = 'rgba(70,34,14,.4)'; shape(0, 2.1); g.fillStyle = 'rgba(238,190,130,.55)'; shape(2.4, 1); g.fillStyle = '#1c0c06'; shape(0, 1); }); };
  for (const [x, y, l, t] of [[-30, 0.055, 122, 4.2], [724, 0.12, 130, 3.6], [738, 0.215, 110, 4.4], [-30, 0.335, 112, 4], [-24, 0.43, 104, 3], [730, 0.385, 120, 3.4], [-30, 0.58, 126, 4.6], [726, 0.61, 130, 4], [744, 0.69, 100, 3.2], [-24, 0.7, 108, 3.4], [728, 0.85, 124, 4.6], [-30, 0.845, 116, 3.8], [734, 0.955, 120, 3.8]]) crack(x, y * H, l, t);
  for (let i = 0; i < 70; i++) { const x = r() * W, y = r() * H, l = 18 + r() * 95, a = (r() - 0.5) * 1.5 + (r() < 0.2 ? 1.2 : 0), b = (r() - 0.5) * 8, w = 0.8 + r() * 1.3, mid = x > 60 && x < 740, o = (0.16 + r() * 0.3) * (mid ? 0.6 : 1.2); wrap(y, () => { const X = x + Math.cos(a) * l, Y = Math.sin(a) * l; for (const [c, dy] of [['rgba(60,28,10,' + o + ')', 0], ['rgba(246,204,148,' + o * 0.95 + ')', 1.6]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, dy); g.quadraticCurveTo((x + X) / 2 + b, Y / 2 + b + dy, X, Y + dy); g.stroke(); } }); }
  for (let i = 0; i < 34; i++) { const x = r() * W, y = r() * H, q = 2.5 + r() * 6, soft = x > 80 && x < 740 ? 0.16 : 0.45; wrap(y, () => { g.fillStyle = 'rgba(64,30,12,' + soft + ')'; g.beginPath(); g.ellipse(x, 0, q * 1.5, q, r(), 0, 7); g.fill(); g.strokeStyle = 'rgba(244,200,142,' + soft + ')'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(x, 1, q * 1.5, q, 0, 0.3, 2.8); g.stroke(); }); }
  for (const [x, y, q] of [[655, 0.4, 82], [120, 0.655, 70], [330, 0.93, 88]]) wrap(y * H, () => { for (let t = 0; t < 7; t += 0.05) { g.strokeStyle = 'rgba(58,26,10,' + (0.09 + 0.13 * Math.abs(Math.sin(t * 1.3 + x))) + ')'; g.lineWidth = 3 + 4 * Math.abs(Math.sin(t * 2.1 + 1)); g.beginPath(); g.ellipse(x, 0, q, q * 0.96, 0, t, t + 0.05); g.stroke(); } g.fillStyle = 'rgba(66,30,12,.07)'; g.beginPath(); g.ellipse(x, 0, q, q * 0.96, 0, 0, 7); g.fill(); });
  for (const [x, y] of [[40, 0.02], [782, 0.025], [44, 0.262], [778, 0.268], [40, 0.51], [784, 0.505], [42, 0.752], [780, 0.76]]) wrap(y * H, () => { const h = g.createLinearGradient(0, 6, 0, 70); h.addColorStop(0, 'rgba(66,26,12,.5)'); h.addColorStop(1, 'rgba(66,26,12,0)'); g.fillStyle = h; g.fillRect(x - 6, 4, 12, 66); g.fillStyle = 'rgba(40,16,8,.55)'; g.beginPath(); g.arc(x, 0, 13, 0, 7); g.fill(); g.fillStyle = '#2c2422'; g.beginPath(); g.arc(x, 0, 8.500, 0, 7); g.fill(); g.fillStyle = 'rgba(200,170,150,.45)'; g.beginPath(); g.arc(x - 2.5, -2.5, 3, 0, 7); g.fill(); });
  return c.toDataURL('image/webp', 0.72);
};

const paintGrain = () => { const W = 410, H = 230, S = 2, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), d = g.createImageData(W, H);
const hash = (x, y) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }; const noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), a = x - X, q = y - Y, u = a * a * (3 - 2 * a), v = q * q * (3 - 2 * q); return (hash(X, Y) * (1 - u) + hash(X + 1, Y) * u) * (1 - v) + (hash(X, Y + 1) * (1 - u) + hash(X + 1, Y + 1) * u) * v; };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = y / H, n = 0.55 * noise(x * S / 210, y * S / 46) + 0.3 * noise(x * S / 90 + 7, y * S / 17) + 0.15 * noise(x * S / 40, y * S / 5), v = Math.min(1, Math.max(0, (t * 1.5 - 0.12 + (n - 0.5) * 0.75 * Math.sin(Math.PI * Math.min(1, t * 1.1))))); const e = v * v * (3 - 2 * v), i = (y * W + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = 255 * e * Math.min(1, t * 12) ; if (y > H - 15) d.data[i + 3] = Math.max(d.data[i + 3], 255 * (y - H + 15) / 14); }
g.putImageData(d, 0, 0); return c.toDataURL('image/webp', 0.8); };

const burn = (w, h, body, under = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><filter id="r" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="2.200" xChannelSelector="R" yChannelSelector="G"/></filter><filter id="h" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="3" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="2"/></filter></defs>${under}<g fill="none" stroke="#7a3a10" stroke-width="5" opacity=".42" stroke-linecap="round" stroke-linejoin="round" filter="url(#h)">${body}</g><g transform="translate(0 1.200)" fill="none" stroke="#ffd9a0" stroke-width="2" opacity=".5" filter="url(#r)">${body}</g><g fill="none" stroke="#1f0b04" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" filter="url(#r)">${body}</g></svg>`;
const corner = 'M34 7H17Q17 17 7 17V34';
const sanded = '<defs><linearGradient id="s" x2="0" y2="1"><stop offset="0" stop-color="#4a200c" stop-opacity=".5"/><stop offset=".09" stop-color="#ffdca0" stop-opacity=".3"/><stop offset="1" stop-color="#ffdca0" stop-opacity=".3"/></linearGradient></defs><path stroke="none" fill="url(#s)" d="M17 7H103Q103 17 113 17V103Q103 103 103 113H17Q17 103 7 103V17Q17 17 17 7z"/>';
const at = (t) => `<path transform="${t}" d="${corner}"/>`;
const frame = burn(120, 120, at('') + at('translate(120 0) scale(-1 1)') + at('translate(0 120) scale(1 -1)') + at('translate(120 120) scale(-1 -1)') + '<path d="M34 7H86M34 113H86M7 34V86M113 34V86"/>', sanded);
const swirl = (x, y, r, m) => `<path transform="translate(${x} ${y}) scale(${m * r / 10} ${r / 10})" d="M-10 0A10 10 0 0 1 10 0A7.500 7.500 0 0 1 -4.500 1A5 5 0 0 1 5 0A2.600 2.600 0 0 1 0 1"/>`;
const cloud = burn(320, 42, swirl(160, 20, 15, 1) + swirl(134, 27, 10.5, 1) + swirl(186, 27, 10.5, -1) + swirl(113, 31, 7, 1) + swirl(207, 31, 7, -1) + '<path d="M60 36H260M84 31H26M236 31H294M52 36H40M268 36H280M96 26H70M224 26H250"/>');

const etch = async (uri) => {
  const blur = (src, w, h, s) => { const r = Math.ceil(s * 2.5), k = []; let t = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * s * s)); k.push(v); t += v; } const pass = (a, dx, dy) => { const o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -r; i <= r; i++) { const X = Math.min(w - 1, Math.max(0, x + dx * i)), Y = Math.min(h - 1, Math.max(0, y + dy * i)); v += a[Y * w + X] * k[i + r]; } o[y * w + x] = v / t; } return o; }; return pass(pass(src, 1, 0), 0, 1); };
    const im = new Image(); im.src = uri; await im.decode();
    const w = Math.min(512, im.width), h = Math.round(im.height * w / im.width), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0, w, h); const d = g.getImageData(0, 0, w, h), L = new Float32Array(w * h), A = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) { const a = d.data[i * 4 + 3] / 255; A[i] = a; L[i] = a * (0.3 * d.data[i * 4] + 0.59 * d.data[i * 4 + 1] + 0.11 * d.data[i * 4 + 2]) / 255 + (1 - a); }
    const f = blur(L, w, h, 1.1), s = blur(L, w, h, 3.2), wide = blur(L, w, h, 12), rim = blur(A, w, h, 1.4);
    for (let i = 0; i < w * h; i++) { const line = Math.min(1, Math.max(0, (s[i] - f[i]) * 16 - 0.12)); const shade = A[i] * Math.max(0, 0.42 - f[i]) * 1.1; const edge = Math.min(1, Math.max(0, Math.abs(A[i + 1] - A[i - 1]) + Math.abs((A[i + w] ?? 0) - (A[i - w] ?? 0)) - 0.25) * 1.4); const v = Math.min(1, Math.max(line * (A[i] > 0.9 ? 1 : A[i] ** 2), edge, shade * A[i] ** 2)); d.data[i * 4] = 62 - 26 * v; d.data[i * 4 + 1] = 27 - 12 * v; d.data[i * 4 + 2] = 8; d.data[i * 4 + 3] = 255 * v * 0.95; }
    g.putImageData(d, 0, 0);
  return c.toDataURL('image/webp', 0.8);
};

save('cedar', await page.evaluate(paintCedar));
save('grain', await page.evaluate(paintGrain));
for (const [name, drawing, width, height] of [['burnt-frame', frame, 120, 120], ['burnt-cloud', cloud, 320, 42]]) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<body style="margin:0;line-height:0">${drawing}`);
  const shot = await page.screenshot({ omitBackground: true });
  save(name, await encode(`data:image/png;base64,${shot.toString('base64')}`, 0.85));
}
save('etched-dragon', await page.evaluate(etch, `data:image/webp;base64,${readFileSync('packages/client/public/portraits/ryusei.webp').toString('base64')}`));
await browser.close();
