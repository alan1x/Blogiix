import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const source = fileURLToPath(new URL('../images/01-ink-meadow_4k.png', import.meta.url));
const output = fileURLToPath(new URL('../images/meadow-no-sky-4k-v2.webp', import.meta.url));
const { data: pixels, info: { width, height } } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const ink = await sharp(source).removeAlpha().greyscale().raw().toBuffer();
assert.equal(width, 4796);
assert.equal(height, 2688);
assert.equal(ink.length, width * height);

// The artwork is composed on exactly four times the former 1199 × 672 canvas,
// so the hand-tuned horizon and subject coordinates scale linearly.
const scale = width / 1199;
const ridge = [[0, 294], [100, 290], [200, 294], [250, 292], [300, 286], [350, 285], [400, 280], [450, 277], [490, 273], [495, 277], [540, 277], [600, 269], [650, 271], [700, 262], [750, 258], [800, 249], [850, 245], [900, 237], [950, 221], [1000, 207], [1050, 200], [1100, 185], [1150, 166], [1199, 154]]
  .map(([x, y]) => [x * scale, y * scale]);
const allowed = new Uint8Array(width * height);
let segment = 0;
for (let x = 0; x < width; x++) {
  while (ridge[segment + 1][0] < x) segment++;
  const [left, right] = [ridge[segment], ridge[segment + 1]];
  const baseline = left[1] + (right[1] - left[1]) * (x - left[0]) / (right[0] - left[0]);
  const fringe = (x < 495 * scale ? 24 : x < 900 * scale ? 45 : 110) * scale;
  for (let y = Math.max(0, Math.floor(baseline - fringe)); y < height; y++) {
    if (y >= baseline || ink[y * width + x] < 128) allowed[y * width + x] = 1;
  }
}

// Follow connected ink at the horizon to retain fine grass tips and tree silhouettes.
const ground = new Uint8Array(width * height);
const queue = new Int32Array(ground.length);
let head = 0;
let tail = 0;
for (let x = 0; x < width; x++) {
  const index = (height - 1) * width + x;
  ground[index] = 1;
  queue[tail++] = index;
}
while (head < tail) {
  const index = queue[head++];
  const x = index % width;
  const y = Math.floor(index / width);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue;
    const next = index + dy * width + dx;
    if (allowed[next] && !ground[next]) {
      ground[next] = 1;
      queue[tail++] = next;
    }
  }
}
const kidPathBase = `M870 121 Q852 123 851 141 L852 153 L860 165 L855 173 L839 178
  L827 191 L817 196 L805 203 L802 213 L815 219 L828 222 L840 216
  L833 228 L834 248 L829 269 L835 290 L836 309 L848 322 L876 322
  L892 302 L902 278 L906 252 L900 221 L902 207 L900 197 L892 185
  L886 175 L883 169 L893 153 L896 137 L890 126 Z`;
const kidPath = kidPathBase.replace(/-?\d+(?:\.\d+)?/g, value => String(Math.round(Number(value) * scale)));
const kid = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path fill="white" d="${kidPath}"/></svg>`)).ensureAlpha().raw().toBuffer();
// The small bird at (733,180)-(768,195) is intentionally dropped: it is the
// stray mark below the horizon that should not survive the sky removal.
const birds = [[974, 14, 1098, 73], [934, 121, 980, 162], [982, 111, 1013, 134]]
  .map(([left, top, right, bottom]) => [left, top, right, bottom].map(value => Math.round(value * scale)));
for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
  const index = y * width + x;
  if (ground[index]) continue;
  const subject = kid[index * 4 + 3] || birds.some(([left, top, right, bottom]) => x >= left && x < right && y >= top && y < bottom);
  if (!subject || ink[index] >= 250) pixels[index * 4 + 3] = 0;
}
await sharp(pixels, { raw: { width, height, channels: 4 } })
  .resize({ width: 3840, height: 2160, fit: 'contain', position: 'south', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
  .sharpen({ sigma: 0.5, m1: 0.5, m2: 1 })
  .webp({ quality: 85, alphaQuality: 100, effort: 6 })
  .toFile(output);
console.log('Removed the cloudy sky from the 4K artwork and wrote the transparent WebP derivative.');
