const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const length = point => Math.hypot(...point);
const between = (from, to) => [to[0] - from[0], to[1] - from[1]];
const blend = (a, b, ratio) => a + (b - a) * ratio;

export function parseCircuit(csv) {
  const source = csv.split(/\r?\n/).filter(line => line.trim() && !line.startsWith('#'))
    .map(line => line.split(',').map(Number));
  if (source.length < 12 || source.some(row => row.length !== 4 || !row.every(Number.isFinite))) {
    throw new Error('Track geometry could not be read.');
  }
  if (length(between(source[0], source.at(-1))) < .05) source.pop();

  const cumulative = [0];
  for (let i = 0; i < source.length; i++) {
    const next = source[(i + 1) % source.length];
    cumulative.push(cumulative[i] + length(between(source[i], next)));
  }
  const total = cumulative.at(-1);
  const count = Math.round(total / 11);
  let segment = 0;
  const samples = Array.from({ length: count }, (_, i) => {
    const distance = i * total / count;
    while (cumulative[segment + 1] <= distance) segment++;
    const from = source[segment];
    const to = source[(segment + 1) % source.length];
    const ratio = (distance - cumulative[segment]) / (cumulative[segment + 1] - cumulative[segment]);
    return from.map((value, axis) => blend(value, to[axis], ratio));
  });

  return samples.map(([x, y, right, left], i) => {
    const tangent = between(samples[(i - 1 + count) % count], samples[(i + 1) % count]);
    const magnitude = length(tangent);
    return { x, y, nx: -tangent[1] / magnitude, ny: tangent[0] / magnitude, left, right };
  });
}

export function pathAt(track, offsets = null, scale = 1) {
  return track.map(({ x, y, nx, ny }, i) => {
    const offset = offsets ? offsets[i] * scale : 0;
    return [x + nx * offset, y + ny * offset];
  });
}

export function minimizeCurvature(track) {
  const count = track.length;
  let offsets = new Float64Array(count);
  let next = new Float64Array(count);
  const bendX = new Float64Array(count);
  const bendY = new Float64Array(count);
  const margin = 1.1;

  // Project gradient steps for the squared second difference onto each lateral bound.
  for (let iteration = 0; iteration < 750; iteration++) {
    const points = pathAt(track, offsets);
    for (let i = 0; i < count; i++) {
      const prev = points[(i - 1 + count) % count];
      const current = points[i];
      const following = points[(i + 1) % count];
      bendX[i] = prev[0] - 2 * current[0] + following[0];
      bendY[i] = prev[1] - 2 * current[1] + following[1];
    }
    for (let i = 0; i < count; i++) {
      const prev = (i - 1 + count) % count;
      const following = (i + 1) % count;
      const { nx, ny, right, left } = track[i];
      const gradient = nx * (bendX[prev] - 2 * bendX[i] + bendX[following])
        + ny * (bendY[prev] - 2 * bendY[i] + bendY[following]);
      next[i] = clamp(offsets[i] - .09 * gradient, -Math.max(0, right - margin), Math.max(0, left - margin));
    }
    [offsets, next] = [next, offsets];
  }
  return offsets;
}

export function simulate(points, grip) {
  const count = points.length;
  const distance = new Float64Array(count);
  const speedSquared = new Float64Array(count);
  const speedLimitSquared = 85 ** 2;

  for (let i = 0; i < count; i++) {
    const prev = points[(i - 1 + count) % count];
    const current = points[i];
    const next = points[(i + 1) % count];
    const a = between(prev, current);
    const b = between(current, next);
    distance[i] = length(b);
    const cross = Math.abs(a[0] * b[1] - a[1] * b[0]);
    const curvature = 2 * cross / Math.max(.001, length(a) * length(b) * length(between(prev, next)));
    speedSquared[i] = Math.min(speedLimitSquared, grip * 9.81 / Math.max(.00001, curvature));
  }

  // Two full sweeps in each direction propagate corner limits across the start line.
  for (let step = 0; step < count * 2; step++) {
    const i = step % count;
    const next = (i + 1) % count;
    const acceleration = 9 - 5 * speedSquared[i] / speedLimitSquared;
    speedSquared[next] = Math.min(speedSquared[next], speedSquared[i] + 2 * acceleration * distance[i]);
  }
  for (let step = count * 2 - 1; step >= 0; step--) {
    const i = step % count;
    const next = (i + 1) % count;
    speedSquared[i] = Math.min(speedSquared[i], speedSquared[next] + 2 * 13 * distance[i]);
  }

  const speeds = speedSquared.map(Math.sqrt);
  const times = [0];
  const distances = [0];
  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count;
    times.push(times[i] + 2 * distance[i] / (speeds[i] + speeds[next]));
    distances.push(distances[i] + distance[i]);
  }
  return { points, speeds, times, distances, seconds: times.at(-1) };
}
