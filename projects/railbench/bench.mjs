import { end, floor, simulate, start, step, supply } from './model.mjs';

const get = id => document.getElementById(id);
const canvas = get('scope');
const ctx = canvas.getContext('2d');
const controls = get('controls');
const cursor = get('cursor');
const run = get('run');
const result = get('result');
const time = get('time');
const topView = get('top-view');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const selection = { placement: 'far', wake: 'together', capacitance: 100 };
let active, comparison, selectedTime, board;
let chartWidth = 0, chartHeight = 0, frame = 0;
let playing = false;

function drawScope() {
  if (!ctx || !chartWidth || !chartHeight || !active) return;
  const x0 = 40, x1 = chartWidth - 10, y0 = 11, y1 = chartHeight - 27;
  const minVoltage = 1.55, maxVoltage = 2.03;
  const x = t => x0 + (t - start) / (end - start) * (x1 - x0);
  const y = v => y1 - (v - minVoltage) / (maxVoltage - minVoltage) * (y1 - y0);
  ctx.clearRect(0, 0, chartWidth, chartHeight);
  ctx.fillStyle = '#08121e';
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.font = '12px "DM Mono", monospace';
  ctx.lineWidth = 1;

  function drawLine(xA, yA, xB, yB, color, dash = []) {
    ctx.strokeStyle = color;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(xA, yA);
    ctx.lineTo(xB, yB);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (const volts of [1.6, 1.7, 1.8, 1.9, 2]) {
    const tickY = y(volts);
    drawLine(x0, tickY, x1, tickY, volts === floor ? '#ff9aab' : '#263b50', volts === floor ? [3, 4] : []);
    ctx.fillStyle = volts === floor ? '#ff9aab' : '#aab6c8';
    ctx.fillText(volts.toFixed(2), x0 - 5, tickY);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const ns of [0, 50, 100, 150, 200]) {
    const tickX = x(ns);
    drawLine(tickX, y0, tickX, y1, '#263b50');
    ctx.fillStyle = '#aab6c8';
    ctx.fillText(ns.toString(), tickX, y1 + 5);
  }
  ctx.textAlign = 'right';
  ctx.fillText('ns', x1, y1 + 5);

  function wave(points, color, dash) {
    ctx.strokeStyle = color;
    ctx.setLineDash(dash);
    ctx.lineWidth = 2;
    ctx.beginPath();
    points.forEach(({ t, rail }, i) => i ? ctx.lineTo(x(t), y(rail)) : ctx.moveTo(x(t), y(rail)));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  wave(comparison.points, '#b5a3ee', [5, 4]);
  wave(active.points, '#7dd3fc', []);
  const sample = active.points[Math.round((selectedTime - start) / step)];
  ctx.lineWidth = 1;
  drawLine(x(sample.t), y0, x(sample.t), y1, '#d3edffab');
  ctx.beginPath();
  ctx.arc(x(sample.t), y(sample.rail), 3.7, 0, Math.PI * 2);
  ctx.fillStyle = '#e1f4ff';
  ctx.fill();
}

function resizeScope() {
  if (!ctx) return;
  chartWidth = canvas.clientWidth;
  chartHeight = canvas.clientHeight;
  if (!chartWidth || !chartHeight) return;
  const pixelRatio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(chartWidth * pixelRatio);
  canvas.height = Math.round(chartHeight * pixelRatio);
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  drawScope();
}

function setTime(value) {
  selectedTime = Math.round(value / step) * step;
  cursor.value = String(selectedTime);
  const sample = active.points[Math.round((selectedTime - start) / step)];
  time.textContent = `${Number(selectedTime.toFixed(2))} ns · ${sample.rail.toFixed(3)} V`;
  if (!playing) cursor.setAttribute('aria-valuetext', time.textContent);
  drawScope();
  board?.show(selection.placement, selection.wake, selectedTime, playing);
}

function stop() {
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
  playing = false;
  run.textContent = 'Run wake-up';
}

function update() {
  stop();
  const other = selection.placement === 'near' ? 'far' : 'near';
  active = simulate(selection);
  comparison = simulate({ ...selection, placement: other });
  const voltage = active.minimum.rail;
  const droop = Math.round((supply - voltage) * 1000);
  const difference = Math.round((comparison.minimum.rail - voltage) * 1000);
  const verdict = voltage < floor ? 'below' : 'above';
  const relative = difference === 0 ? 'about the same as the selected pad'
    : `${Math.abs(difference)} mV ${difference > 0 ? 'higher' : 'lower'}`;
  const displayVoltage = voltage.toFixed(Math.abs(voltage - floor) < .001 ? 4 : 3);
  const summary = `${displayVoltage} V minimum · ${droop} mV droop`;
  const note = `${verdict === 'below' ? 'Below' : 'Above'} the demo limit. ${other === 'near' ? 'Near' : 'Far'} pad minimum is ${relative}.`;
  result.dataset.below = String(voltage < floor);
  const highlight = document.createElement('strong');
  highlight.textContent = summary;
  result.replaceChildren(highlight, note);
  canvas.setAttribute('aria-label',
    `Simulated voltage versus time. ${selection.placement} pad has a minimum of ${displayVoltage} volts at ${active.minimum.t} nanoseconds. The ${other} pad has a minimum of ${comparison.minimum.rail.toFixed(3)} volts. The limit is 1.70 volts.`);
  setTime(active.minimum.t);
}

function selectPlacement(value) {
  const option = controls.querySelector(`input[name="placement"][value="${value}"]`);
  if (option.checked) return;
  option.checked = true;
  selection.placement = value;
  update();
}

controls.addEventListener('change', event => {
  const { name, value } = event.target;
  if (event.target.id === 'capacitance') selection.capacitance = Number(value);
  else if (name === 'placement' || name === 'wake') selection[name] = value;
  update();
});
cursor.addEventListener('input', () => {
  stop();
  setTime(Number(cursor.value));
});
run.addEventListener('click', () => {
  if (playing) {
    stop();
    setTime(selectedTime);
    return;
  }
  if (reducedMotion.matches) {
    setTime(active.minimum.t);
    return;
  }
  playing = true;
  run.textContent = 'Pause playback';
  setTime(start);
  const beginning = performance.now();
  function advance(now) {
    const fraction = Math.max(0, (now - beginning) / 3200);
    if (fraction >= 1) {
      stop();
      setTime(active.minimum.t);
      return;
    }
    setTime(start + fraction * (end - start));
    frame = requestAnimationFrame(advance);
  }
  frame = requestAnimationFrame(advance);
});
reducedMotion.addEventListener('change', event => {
  if (!event.matches || !playing) return;
  stop();
  setTime(active.minimum.t);
});
topView.addEventListener('click', () => {
  const flat = topView.getAttribute('aria-pressed') === 'false';
  topView.setAttribute('aria-pressed', String(flat));
  board?.useTopView(flat);
});

for (const name of ['placement', 'wake']) {
  selection[name] = controls.querySelector(`input[name="${name}"]:checked`).value;
}
selection.capacitance = Number(get('capacitance').value);
update();
new ResizeObserver(resizeScope).observe(canvas);
resizeScope();

const boardCanvas = get('board');
const fallback = get('board-fallback');
function showFallback(message) {
  boardCanvas.hidden = true;
  fallback.hidden = false;
  get('board-message').textContent = message;
  for (const id of ['top-view', 'board-help', 'board-labels']) get(id).hidden = true;
}

try {
  const { makeBoard } = await import('./board.bundle.mjs');
  const labels = Object.fromEntries(['cpu', 'near', 'far'].map(name => [name, get(`label-${name}`)]));
  board = makeBoard(boardCanvas, get('board-stage'), labels, selectPlacement, () => topView.setAttribute('aria-pressed', 'false'));
  for (const id of ['board', 'top-view', 'board-help', 'board-labels']) get(id).hidden = false;
  fallback.hidden = true;
  setTime(selectedTime);
  boardCanvas.addEventListener('webglcontextlost', () => {
    board = undefined;
    showFallback('The 3D view stopped. Reload to reopen it. The scope and capacitor controls are still available.');
  });
} catch {
  showFallback('The 3D view is unavailable in this browser. You can still move the capacitor using the controls and compare the waveforms.');
}
