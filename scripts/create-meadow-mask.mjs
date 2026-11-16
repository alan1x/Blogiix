import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const source = fileURLToPath(new URL('../images/ink-meadow.png', import.meta.url));
const destination = fileURLToPath(new URL('../images/ink-meadow-mask.png', import.meta.url));
const { data: ink, info: { width, height } } = await sharp(source).flatten({ background: 'white' }).greyscale().raw().toBuffer({ resolveWithObject: true });
assert.equal(width, 1199);
assert.equal(height, 672);

const ridge = [[0, 400], [150, 399], [220, 359], [270, 338], [274, 323], [295, 314], [335, 314], [360, 309], [410, 298], [480, 299], [495, 277], [540, 277], [600, 269], [650, 271], [700, 262], [750, 258], [800, 249], [850, 245], [900, 237], [950, 221], [1000, 207], [1050, 200], [1100, 185], [1150, 166], [1199, 154]];
const allowed = new Uint8Array(width * height);
let segment = 0;
for (let x = 0; x < width; x++) {
  while (ridge[segment + 1][0] < x) segment++;
  const [left, right] = [ridge[segment], ridge[segment + 1]];
  const baseline = left[1] + (right[1] - left[1]) * (x - left[0]) / (right[0] - left[0]);
  const fringe = x < 250 ? 20 : x < 900 ? 38 : 100;
  for (let y = Math.max(0, Math.floor(baseline - fringe)); y < height; y++) {
    if (y >= baseline || ink[y * width + x] < 128) allowed[y * width + x] = 1;
  }
}

// Keep only ink connected to the grass, excluding detached sky hatching and waves.
const mask = new Uint8Array(width * height);
const queue = new Int32Array(mask.length);
let head = 0;
let tail = 0;
for (let x = 0; x < width; x++) {
  const index = (height - 1) * width + x;
  mask[index] = 255;
  queue[tail++] = index;
}
while (head < tail) {
  const index = queue[head++];
  const x = index % width;
  const y = Math.floor(index / width);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue;
    const next = index + dy * width + dx;
    if (allowed[next] && !mask[next]) {
      mask[next] = 255;
      queue[tail++] = next;
    }
  }
}

const still = [`
  M870 121 Q852 123 851 141 L852 153 L860 165 L855 173 L839 178
  L827 191 L817 196 L805 203 L802 213 L815 219 L828 222 L840 216
  L833 228 L834 248 L829 269 L835 290 L836 309 L848 322 L876 322
  L892 302 L902 278 L906 252 L900 221 L902 207 L900 197 L892 185
  L886 175 L883 169 L893 153 L896 137 L890 126 Z`, `
  M850 246 L889 242 L906 257 L918 285 L921 316 L943 351 L948 380
  L958 408 L979 434 L1008 458 L1027 481 L1042 498 L1071 525
  L1095 553 L1126 584 L1147 617 L1168 649 L1185 672 H753
  L743 652 L735 631 L749 606 L744 580 L760 554 L757 530
  L765 503 L769 471 L775 438 L791 405 L797 380 L818 340 L824 310
  L838 290 L836 270 Z`, `
  M0 0 H495 V265 L480 272 L440 276 L400 282 L360 286 L330 292
  L300 299 L275 306 H0 Z`];
const protection = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${still.map(path => `<path fill="white" d="${path}"/>`).join('')}</svg>`)).ensureAlpha().raw().toBuffer();
for (let index = 0; index < mask.length; index++) {
  if (protection[index * 4 + 3] > 0) mask[index] = 0;
}

for (const [left, top, right, bottom] of [[974, 14, 1098, 73], [934, 121, 980, 162], [982, 111, 1013, 134], [765, 187, 780, 200]]) {
  const boxWidth = right - left;
  const boxHeight = bottom - top;
  const outside = new Uint8Array(boxWidth * boxHeight);
  const points = [];
  function add(x, y) {
    if (x < 0 || y < 0 || x >= boxWidth || y >= boxHeight) return;
    const index = y * boxWidth + x;
    if (!outside[index] && ink[(top + y) * width + left + x] >= 128) {
      outside[index] = 1;
      points.push([x, y]);
    }
  }
  for (let x = 0; x < boxWidth; x++) { add(x, 0); add(x, boxHeight - 1); }
  for (let y = 0; y < boxHeight; y++) { add(0, y); add(boxWidth - 1, y); }
  for (let index = 0; index < points.length; index++) {
    const [x, y] = points[index];
    add(x - 1, y); add(x + 1, y); add(x, y - 1); add(x, y + 1);
  }
  for (let y = 0; y < boxHeight; y++) for (let x = 0; x < boxWidth; x++) {
    if (!outside[y * boxWidth + x]) mask[(top + y) * width + left + x] = 255;
  }
}

assert(mask.some(value => value === 255));
assert(mask.every(value => value === 0 || value === 255));
await sharp(mask, { raw: { width, height, channels: 1 } }).png({ palette: true, colours: 2, dither: 0 }).toFile(destination);
console.log('Created aligned 1199 × 672 binary mask: white grass/birds, black still subjects.');
