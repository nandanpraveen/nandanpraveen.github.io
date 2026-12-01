const find = id => document.getElementById(id);
const gallery = find('gallery');
const result = find('result');
const queryInput = find('query');
const add = find('add');
const compare = find('compare');
const queryPreview = find('query-preview');
const references = [];
const cropSize = 64;
const maxPhotos = 18;
let query;
let queryRequest = 0;

function fingerprint(pixels) {
  const features = [];
  const intensity = (x, y) => {
    const i = (y * cropSize + x) * 4;
    return (.2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2]) / 255;
  };
  for (let top = 0; top < cropSize; top += 8) {
    for (let left = 0; left < cropSize; left += 8) {
      let brightness = 0;
      let redGreen = 0;
      let blueGreen = 0;
      let horizontal = 0;
      let vertical = 0;
      for (let y = top; y < top + 8; y++) {
        for (let x = left; x < left + 8; x++) {
          const i = (y * cropSize + x) * 4;
          const current = intensity(x, y);
          brightness += current;
          redGreen += (pixels[i] - pixels[i + 1]) / 255;
          blueGreen += (pixels[i + 2] - pixels[i + 1]) / 255;
          horizontal += Math.abs(current - intensity(Math.min(cropSize - 1, x + 1), y));
          vertical += Math.abs(current - intensity(x, Math.min(cropSize - 1, y + 1)));
        }
      }
      features.push([brightness, redGreen, blueGreen, horizontal, vertical].map(value => value / 64));
    }
  }
  const mean = features.reduce((sum, feature) => sum + feature[0], 0) / features.length;
  return features.flatMap(([light, red, blue, dx, dy]) => [light - mean, red, blue, 2 * dx, 2 * dy]);
}

async function readPhoto(file) {
  if (file.size > 16 * 1024 * 1024) throw new Error('Use photos under 16 MB each.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = cropSize;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    ctx.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2,
      side, side, 0, 0, cropSize, cropSize);
    return { canvas, features: fingerprint(ctx.getImageData(0, 0, cropSize, cropSize).data) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function refresh() {
  compare.disabled = !query || !references.length;
  find('reference-empty').hidden = references.length > 0;
  find('ranking').replaceChildren();
  result.textContent = compare.disabled
    ? 'Add reference photos and choose a query image.'
    : 'Ready to compare against ' + references.length + ' reference photo' + (references.length === 1 ? '.' : 's.');
}

function addReference(name, photo) {
  const reference = { name, ...photo };
  references.push(reference);
  const item = document.createElement('li');
  const label = document.createElement('span');
  label.textContent = name;
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = 'Remove';
  remove.setAttribute('aria-label', 'Remove reference for ' + name);
  remove.addEventListener('click', () => {
    references.splice(references.indexOf(reference), 1);
    item.remove();
    refresh();
  });
  photo.canvas.setAttribute('role', 'img');
  photo.canvas.setAttribute('aria-label', 'Reference photo for ' + name);
  item.append(photo.canvas, label, remove);
  gallery.append(item);
}

add.addEventListener('click', async () => {
  const name = find('name').value.trim();
  const input = find('references');
  const files = Array.from(input.files);
  if (!name || !files.length) {
    result.textContent = 'Enter a cat name and select at least one reference photo.';
    return;
  }
  if (references.length + files.length > maxPhotos) {
    result.textContent = 'The gallery can hold up to ' + maxPhotos + ' reference photos.';
    return;
  }
  add.disabled = true;
  const outcomes = await Promise.allSettled(files.map(readPhoto));
  for (const outcome of outcomes) {
    if (outcome.status === 'fulfilled') addReference(name, outcome.value);
  }
  input.value = '';
  add.disabled = false;
  refresh();
  const failed = outcomes.filter(outcome => outcome.status === 'rejected').length;
  if (failed) result.textContent = failed + ' photo(s) could not be opened. Use supported image files under 16 MB.';
});

queryInput.addEventListener('change', async () => {
  const attempt = ++queryRequest;
  query = null;
  queryPreview.hidden = true;
  refresh();
  const file = queryInput.files[0];
  if (!file) return;
  try {
    const photo = await readPhoto(file);
    if (attempt !== queryRequest) return;
    query = photo;
    queryPreview.getContext('2d').drawImage(query.canvas, 0, 0, queryPreview.width, queryPreview.height);
    queryPreview.hidden = false;
    refresh();
  } catch {
    if (attempt === queryRequest) result.textContent = 'The query image could not be opened. Use a supported image under 16 MB.';
  }
});

compare.addEventListener('click', () => {
  const scores = new Map();
  for (const { name, features } of references) {
    const squared = features.reduce((sum, value, i) => sum + (value - query.features[i]) ** 2, 0);
    const similarity = 100 * Math.exp(-8 * Math.sqrt(squared / features.length));
    scores.set(name, Math.max(similarity, scores.get(name) ?? 0));
  }
  const sorted = [...scores].sort((a, b) => b[1] - a[1]);
  result.textContent = 'Closest reference: ' + sorted[0][0];
  find('ranking').replaceChildren(...sorted.map(([name, score]) => {
    const row = document.createElement('li');
    row.textContent = name + ' · ' + score.toFixed(1) + ' / 100';
    return row;
  }));
});
refresh();
