const get = id => document.getElementById(id);
const canvas = get('course');
const ctx = canvas.getContext('2d');
const button = get('train');
const reset = get('reset');
const rate = get('rate');
const size = 40;
const courseLength = 1800;
const stride = 3;
const weightCount = 29;
const height = canvas.height;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
let pilots;
let seed;
let generation;
let distance;
let bestDistance;
let frame;
let previousTime;
let remainder;
let running;

function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}

function route(x) {
  return height / 2 + 86 * Math.sin(x / 106) + 31 * Math.sin(x / 49);
}

function halfWidth(x) {
  return 88 - 21 * x / courseLength + 10 * Math.sin(x / 170);
}

function pilot(weights, elite = false) {
  return { weights, elite, y: route(0), velocity: 0, distance: 0, alive: true };
}

function steer(p, x) {
  const input = [(p.y - route(x)) / 95, p.velocity / 8,
    (route(x + 28) - p.y) / 95, (route(x + 66) - p.y) / 95,
    (route(x + 105) - p.y) / 95, 1];
  let output = p.weights[weightCount - 1];
  for (let unit = 0; unit < 4; unit++) {
    const activation = input.reduce((sum, value, i) => sum + value * p.weights[unit * 6 + i], 0);
    output += Math.tanh(activation) * p.weights[24 + unit];
  }
  return Math.tanh(output);
}

function nextGeneration() {
  const ranked = [...pilots].sort((a, b) => b.distance - a.distance);
  if (bestDistance >= courseLength) {
    pause();
    get('status').textContent = 'Course complete in generation ' + generation + '.';
    button.textContent = 'Training complete';
    button.disabled = true;
    return;
  }
  const champion = ranked[0].weights;
  const parents = ranked.slice(0, 6);
  pilots = Array.from({ length: size }, (_, i) => {
    if (i === 0) return pilot(champion, true);
    const parent = parents[Math.floor(random() * parents.length)];
    const weights = parent.weights.map(value => random() < .22
      ? clamp(value + (random() - .5) * .45, -4, 4) : value);
    return pilot(weights);
  });
  generation++;
  distance = 0;
  get('status').textContent = 'Generation ' + generation + ' started.';
}

function step() {
  distance += stride;
  for (const p of pilots) {
    if (!p.alive) continue;
    p.velocity = clamp(p.velocity * .95 + .8 * steer(p, distance - stride), -8, 8);
    p.y += p.velocity;
    const allowed = halfWidth(distance) - 6;
    p.alive = Math.abs(p.y - route(distance)) <= allowed;
    if (p.alive) p.distance = distance;
  }
  const stillFlying = pilots.some(p => p.alive);
  if (stillFlying) bestDistance = Math.max(bestDistance, distance);
  if (distance >= courseLength || !stillFlying) nextGeneration();
}

function trace(offset, lead, reverse = false) {
  const count = Math.ceil(canvas.width / 5);
  for (let i = 0; i <= count; i++) {
    const x = (reverse ? count - i : i) * 5;
    const d = clamp(lead + x, 0, courseLength);
    const y = route(d) + offset * halfWidth(d);
    if (i === 0 && !reverse) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
}

function paint() {
  const lead = distance - 140;
  ctx.fillStyle = '#060b15';
  ctx.fillRect(0, 0, canvas.width, height);
  ctx.beginPath();
  trace(-1, lead);
  trace(1, lead, true);
  ctx.closePath();
  ctx.fillStyle = '#142b42';
  ctx.fill();
  ctx.strokeStyle = '#425976';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  trace(0, lead);
  ctx.setLineDash([5, 9]);
  ctx.strokeStyle = '#364b60';
  ctx.stroke();
  ctx.setLineDash([]);
  if (lead + canvas.width > courseLength) {
    const x = courseLength - lead;
    ctx.beginPath();
    ctx.moveTo(x, route(courseLength) - halfWidth(courseLength));
    ctx.lineTo(x, route(courseLength) + halfWidth(courseLength));
    ctx.strokeStyle = '#f1f5f9';
    ctx.stroke();
  }
  const drawPilot = p => {
    ctx.save();
    ctx.translate(140, p.y);
    ctx.rotate(Math.atan2(p.velocity, stride));
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-8, -6);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 6);
    ctx.closePath();
    ctx.fillStyle = p.elite ? '#fb7185' : 'rgba(125, 211, 252, .62)';
    ctx.fill();
    ctx.restore();
  };
  pilots.filter(p => p.alive && !p.elite).forEach(drawPilot);
  pilots.filter(p => p.alive && p.elite).forEach(drawPilot);
  get('generation').textContent = generation;
  get('alive').textContent = pilots.filter(p => p.alive).length + ' / ' + size;
  get('best').textContent = bestDistance.toLocaleString() + ' m';
}

function pause() {
  running = false;
  cancelAnimationFrame(frame);
  button.textContent = 'Resume training';
}

function advance(now) {
  if (!running) return;
  if (previousTime !== null) remainder += Math.min(50, now - previousTime) * Number(rate.value) / 16.67;
  previousTime = now;
  while (remainder >= 1 && running) {
    step();
    remainder--;
  }
  paint();
  if (running) frame = requestAnimationFrame(advance);
}

function restart() {
  pause();
  seed = 92853;
  generation = 1;
  distance = bestDistance = 0;
  // Start with small weights so the initial pilots have modest steering responses.
  pilots = Array.from({ length: size }, () => pilot(Array.from({ length: weightCount }, () => (random() - .5) * .3)));
  button.textContent = 'Start training';
  button.disabled = false;
  get('status').textContent = 'Ready to train.';
  paint();
}

button.addEventListener('click', () => {
  if (running) {
    pause();
    return;
  }
  running = true;
  previousTime = null;
  remainder = 0;
  get('status').textContent = 'Training generation ' + generation + '.';
  button.textContent = 'Pause training';
  frame = requestAnimationFrame(advance);
});
reset.addEventListener('click', restart);
restart();
