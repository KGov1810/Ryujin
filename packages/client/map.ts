import { hexDistance, SANCTUARY, spiral } from '@ryujin/sim';
import { biomes } from './src/scene/biomes.ts';
import { Stage } from './src/scene/stage.ts';
import { WorldMap } from './src/scene/worldmap.ts';

const RANK = 12;
const TEAM = 3;
const WARM_UP = 2;
const LENGTH = 45;
const STARTING_REACH = 19;

const asked = new URLSearchParams(location.search);
const won = Number(asked.get('won') ?? 60);
const zoom = Number(asked.get('zoom') ?? 24);
const report = document.querySelector<HTMLElement>('#report')!;
const stage = new Stage(document.querySelector<HTMLCanvasElement>('#scene')!, window.devicePixelRatio);
const map = new WorldMap(biomes.forest);
stage.applyBiome(biomes.forest);
stage.scene.add(map.object);
map.object.visible = true;

function fit(): void {
  stage.resize(window.innerWidth, window.innerHeight);
  map.resize(window.innerWidth, window.innerHeight, 0);
}
window.addEventListener('resize', fit);
fit();
map.zoomBy(STARTING_REACH / zoom);
map.explore(Array.from({ length: won * 2 }, (_, index) => spiral(index)).filter((hex) => hexDistance(hex, SANCTUARY) > 0).slice(0, won).map(({ q, r }) => [q, r] as const), RANK, TEAM);

const whole = (value: number): string => String(Math.round(value));
const frames: number[] = [];
let slowest = 0;
let opening = 0;
let absences = 0;
document.addEventListener('visibilitychange', () => (absences += document.hidden ? 1 : 0));
let before = performance.now();
let since = 0;
let time = 0;

function sayResult(): void {
  const total = frames.reduce((sum, length) => sum + length, 0);
  const seconds: number[] = [];
  let [spent, count] = [0, 0];
  for (const length of frames) {
    spent += length;
    count++;
    if (spent < 1) continue;
    seconds.push(count / spent);
    [spent, count] = [0, 0];
  }
  report.textContent = [
    `Moyenne : ${whole(frames.length / total)} images par seconde`,
    `Pire seconde : ${whole(Math.min(...seconds))}`,
    `Image la plus longue : ${whole(Math.max(...frames) * 1000)} ms`,
    `Netteté : ${stage.sharpness.toFixed(2)}`,
    `Calcul le plus long : ${whole(slowest)} ms`,
    `Ouverture : ${whole(opening * 1000)} ms`,
    ...(absences > 0 ? ['Page quittée pendant l’essai : à refaire'] : []),
  ].join('\n');
}

function next(now: number): void {
  const elapsed = (now - before) / 1000;
  before = now;
  time += elapsed;
  if (map.object.getObjectByName('siege-crown')) since += Math.min(elapsed, 0.1);
  const run = since - WARM_UP;
  if (run <= 0) opening = Math.max(opening, elapsed);
  if (run > 0 && run < LENGTH) {
    frames.push(elapsed);
    map.drag(260 * elapsed * Math.cos(run * 0.7), 200 * elapsed * Math.cos(run * 1.4));
    report.textContent = `Essai en cours : encore ${Math.ceil(LENGTH - run)} s`;
  }
  const start = performance.now();
  map.update(Math.min(elapsed, 0.1), time);
  if (run > 0) slowest = Math.max(slowest, performance.now() - start);
  stage.render(map.camera, elapsed);
  if (run >= LENGTH) return sayResult();
  requestAnimationFrame(next);
}
requestAnimationFrame(next);
