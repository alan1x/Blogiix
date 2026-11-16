import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const source = fileURLToPath(new URL('../images/ink-meadow.png', import.meta.url));
const destination = fileURLToPath(new URL('../images/meadow-sketch.png', import.meta.url));
const { data: ink, info: { width, height } } = await sharp(source).flatten({ background: 'white' }).greyscale().raw().toBuffer({ resolveWithObject: true });
assert.equal(width, 1199);
assert.equal(height, 672);

async function stencil(paths) {
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${paths.map(path => `<path fill="white" d="${path}"/>`).join('')}</svg>`)).ensureAlpha().raw().toBuffer();
}
const grass = await stencil([`
  M0 475 L39 451 L86 434 L114 451 L168 438 L208 434 L249 422
  L301 419 L348 409 L405 400 L462 383 L518 375 L580 354 L632 344
  L686 337 L731 320 L781 304 L820 289 L805 339 L791 405 L775 438
  L769 471 L765 503 L757 530 L760 554 L744 580 L749 606 L735 631
  L743 652 L753 672 H0 Z`, `
  M907 205 L940 184 L970 173 L1000 158 L1030 150 L1060 128
  L1090 113 L1120 115 L1150 90 L1170 102 L1199 88 V672 H1185
  L1168 649 L1147 617 L1126 584 L1095 553 L1071 525 L1042 498
  L1027 481 L1008 458 L979 434 L958 408 L948 380 L943 351 L921 316
  L918 285 Z`]);
const kid = await stencil([`
  M870 121 Q852 123 851 141 L852 153 L860 165 L855 173 L839 178
  L827 191 L817 196 L805 203 L802 213 L815 219 L828 222 L840 216
  L833 228 L834 248 L829 269 L835 290 L836 309 L848 322
  L838 346 L840 363 L829 375 L836 381 L853 377 L865 362 L869 347
  L876 350 L878 371 L889 380 L912 380 L915 373 L901 360 L894 341
  L898 319 L902 278 L906 252 L900 221 L902 207 L900 197 L892 185
  L886 175 L883 169 L893 153 L896 137 L890 126 Z`]);
const birds = [[974, 14, 1098, 73], [934, 121, 980, 162], [982, 111, 1013, 134]];
const blades = new Uint8Array(width * height);
const seen = new Uint8Array(width * height);
const queue = new Int32Array(width * height);
for (let start = 0; start < seen.length; start++) {
  if (seen[start] || ink[start] < 160) continue;
  let head = 0;
  let tail = 1;
  let overlap = 0;
  queue[0] = start;
  seen[start] = 1;
  while (head < tail) {
    const index = queue[head++];
    const x = index % width;
    const y = Math.floor(index / width);
    if (grass[index * 4 + 3]) overlap++;
    for (const next of [x > 0 ? index - 1 : -1, x < width - 1 ? index + 1 : -1, y > 0 ? index - width : -1, y < height - 1 ? index + width : -1]) {
      if (next >= 0 && !seen[next] && ink[next] >= 160) {
        seen[next] = 1;
        queue[tail++] = next;
      }
    }
  }
  // Keep complete blade silhouettes, rather than clipping their tips to a polygon.
  if (tail >= 20 && overlap / tail > 0.4) {
    for (let point = 0; point < tail; point++) blades[queue[point]] = 1;
  }
}
const pixels = Buffer.alloc(width * height * 4);
for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
  const index = y * width + x;
  const offset = index * 4;
  let alpha = 0;
  if (blades[index] && !kid[offset + 3]) alpha = ink[index];
  if (x > 900 && grass[offset + 3]) {
    const gx = -ink[index - width - 1] + ink[index - width + 1] - 2 * ink[index - 1] + 2 * ink[index + 1] - ink[index + width - 1] + ink[index + width + 1];
    const gy = -ink[index - width - 1] - 2 * ink[index - width] - ink[index - width + 1] + ink[index + width - 1] + 2 * ink[index + width] + ink[index + width + 1];
    alpha = Math.max(alpha, Math.min(255, Math.hypot(gx, gy) / 2) * grass[offset + 3] / 255);
  }
  if (kid[offset + 3] || birds.some(([left, top, right, bottom]) => x >= left && x < right && y >= top && y < bottom)) {
    alpha = Math.max(alpha, 255 - ink[index]);
  }
  pixels[offset] = 45;
  pixels[offset + 1] = 43;
  pixels[offset + 2] = 40;
  pixels[offset + 3] = Math.round(alpha);
}
await sharp(pixels, { raw: { width, height, channels: 4 } }).png().toFile(destination);
console.log('Created transparent grass, kid and birds sketch.');
