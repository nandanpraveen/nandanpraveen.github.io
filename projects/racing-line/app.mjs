import { parseCircuit, pathAt, minimizeCurvature, simulate } from './solver.mjs';

const element = id => document.getElementById(id);
const circuit = element('circuit');
const grip = element('grip');
const optimize = element('optimize');
const progress = element('progress');
const replay = element('replay');
const status = element('status');
const map = element('map');
const speedChart = element('speeds');
const ink = '#aab6c8';
const centerColor = '#7dd3fc';
const bestColor = '#fb7185';

let track;
let bounds;
let edges;
let offsets;
let center;
let best;
let loadNumber = 0;
let animation = 0;
let startTime = 0;

function stroke(context, points, color, width, dash = [], closed = false) {
  context.beginPath();
  points.forEach(([x, y], i) => i ? context.lineTo(x, y) : context.moveTo(x, y));
  if (closed) context.closePath();
  context.strokeStyle = color;
  context.lineWidth = width;
  context.setLineDash(dash);
  context.lineJoin = 'round';
  context.stroke();
  context.setLineDash([]);
}

function fitGeometry() {
  const left = pathAt(track, track.map(point => point.left));
  const right = pathAt(track, track.map(point => -point.right));
  edges = [left, right];
  const all = left.concat(right);
  const x = all.map(point => point[0]);
  const y = all.map(point => point[1]);
  const xMin = Math.min(...x);
  const xMax = Math.max(...x);
  const yMin = Math.min(...y);
  const yMax = Math.max(...y);
  const scale = Math.min((map.width - 90) / (xMax - xMin), (map.height - 90) / (yMax - yMin));
  bounds = { scale, x: (xMax + xMin) / 2, y: (yMax + yMin) / 2 };
}

function mapPoint([x, y]) {
  return [map.width / 2 + (x - bounds.x) * bounds.scale, map.height / 2 - (y - bounds.y) * bounds.scale];
}

function positionAt(lap, seconds) {
  if (seconds >= lap.seconds) return lap.points[0];
  let lo = 0;
  let hi = lap.times.length - 1;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (lap.times[mid] <= seconds) lo = mid;
    else hi = mid;
  }
  const start = lap.points[lo];
  const end = lap.points[hi % lap.points.length];
  const ratio = (seconds - lap.times[lo]) / (lap.times[hi] - lap.times[lo]);
  return start.map((value, axis) => value + ratio * (end[axis] - value));
}

function drawMap() {
  const ctx = map.getContext('2d');
  ctx.clearRect(0, 0, map.width, map.height);
  ctx.fillStyle = '#060b15';
  ctx.fillRect(0, 0, map.width, map.height);
  for (let x = 0; x < map.width; x += 40) stroke(ctx, [[x, 0], [x, map.height]], '#192536', 1);
  for (let y = 0; y < map.height; y += 40) stroke(ctx, [[0, y], [map.width, y]], '#192536', 1);
  if (!center) return;

  const [left, right] = edges.map(edge => edge.map(mapPoint));
  ctx.beginPath();
  for (const ring of [left, right]) {
    ring.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
  }
  ctx.fillStyle = '#36445b';
  ctx.fill('evenodd');
  for (const edge of [left, right]) stroke(ctx, edge, '#566782', 1, [], true);
  if (best) stroke(ctx, best.points.map(mapPoint), bestColor, 2.6, [], true);
  stroke(ctx, center.points.map(mapPoint), centerColor, 1.7, [5, 6], true);
  stroke(ctx, [left[0], right[0]], '#f1f5f9', 4);

  const elapsed = Number(progress.value) / 1000 * center.seconds;
  for (const [lap, color] of [[center, centerColor], [best, bestColor]]) {
    if (!lap) continue;
    const point = mapPoint(positionAt(lap, elapsed));
    ctx.beginPath();
    ctx.arc(...point, 6, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#030712';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function drawSpeeds() {
  const ctx = speedChart.getContext('2d');
  const width = speedChart.width;
  const height = speedChart.height;
  ctx.clearRect(0, 0, width, height);
  if (!center) return;
  const y = speed => height - 26 - speed / 320 * (height - 44);
  ctx.font = '18px monospace';
  ctx.fillStyle = ink;
  for (const speed of [0, 100, 200, 300]) {
    stroke(ctx, [[60, y(speed)], [width - 12, y(speed)]], '#29384d', 1);
    ctx.fillText(String(speed), 4, y(speed) + 5);
  }
  for (const [lap, color] of [[center, centerColor], [best, bestColor]]) {
    if (!lap) continue;
    const points = Array.from(lap.speeds, (speed, i) => [
      60 + lap.distances[i] / lap.distances.at(-1) * (width - 72),
      y(speed * 3.6),
    ]);
    points.push([width - 12, points[0][1]]);
    stroke(ctx, points, color, 2.5, lap === center ? [5, 5] : []);
  }
}

function pause() {
  cancelAnimationFrame(animation);
  animation = 0;
  replay.textContent = 'Play comparison';
}

function preview(time) {
  const fraction = Math.min(1, (time - startTime) / (center.seconds * 100));
  progress.value = Math.round(fraction * 1000);
  drawMap();
  if (fraction < 1) animation = requestAnimationFrame(preview);
  else pause();
}

function formatTime(seconds) {
  const hundredths = Math.round(seconds * 100);
  const minutes = Math.floor(hundredths / 6000);
  return minutes + ':' + ((hundredths % 6000) / 100).toFixed(2).padStart(5, '0');
}

function compare() {
  pause();
  const lateralGrip = Number(grip.value);
  element('grip-value').textContent = lateralGrip.toFixed(1) + ' g';
  if (!track) return;
  center = simulate(pathAt(track), lateralGrip);
  best = null;
  if (offsets) {
    const candidates = [center, ...[.25, .5, .75, 1].map(scale => simulate(pathAt(track, offsets, scale), lateralGrip))];
    best = candidates.reduce((winner, lap) => lap.seconds < winner.seconds ? lap : winner);
  }
  element('base-time').textContent = formatTime(center.seconds);
  element('best-time').textContent = best ? formatTime(best.seconds) : '—';
  element('gain').textContent = best ? (center.seconds - best.seconds).toFixed(2) + ' s' : '—';
  replay.disabled = !best;
  progress.disabled = !best;
  progress.value = 0;
  status.textContent = best === center ? 'The centerline was fastest in this search.' : '';
  drawMap();
  drawSpeeds();
}

async function loadTrack() {
  const request = ++loadNumber;
  pause();
  optimize.disabled = true;
  replay.disabled = true;
  progress.disabled = true;
  track = offsets = center = best = null;
  for (const id of ['base-time', 'best-time', 'gain']) element(id).textContent = '—';
  drawMap();
  drawSpeeds();
  status.textContent = 'Loading circuit…';
  try {
    const response = await fetch(circuit.value + '.csv');
    if (!response.ok) throw new Error('Could not load circuit data.');
    const nextTrack = parseCircuit(await response.text());
    if (request !== loadNumber) return;
    track = nextTrack;
    fitGeometry();
    optimize.disabled = false;
    compare();
  } catch (error) {
    if (request === loadNumber) status.textContent = error.message;
  }
}

optimize.addEventListener('click', () => {
  offsets = minimizeCurvature(track);
  compare();
});
replay.addEventListener('click', () => {
  if (animation) {
    pause();
    return;
  }
  if (Number(progress.value) >= 1000) progress.value = 0;
  startTime = performance.now() - Number(progress.value) / 1000 * center.seconds * 100;
  replay.textContent = 'Pause comparison';
  animation = requestAnimationFrame(preview);
});
progress.addEventListener('input', () => {
  pause();
  drawMap();
});
grip.addEventListener('input', compare);
circuit.addEventListener('change', loadTrack);
compare();
loadTrack();
