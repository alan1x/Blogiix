import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const source = new URL('../images/image_frontpage.jpg', import.meta.url);
const output = new URL('../images/ink-layers/', import.meta.url);
const { data, info: { width, height } } = await sharp(fileURLToPath(source)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
assert.equal(width, 736);
assert.equal(height, 977);

// Trace only visible contours; the paper gaps between planes intentionally stay empty.
const cutouts = [
  ['foreground-man', `
    M0 644 Q30 640 57 654 L85 674 L111 720 L137 755 L243 764 L310 783
    L351 773 L391 763 L412 742 L428 719 L449 702 L471 710 L481 732
    L510 733 L539 739 L553 759 L544 777 L577 775 L597 799 L633 800
    L661 814 L685 817 L707 831 L736 828 V977 H0 Z
    M148 590 Q139 581 141 568 L138 557 L143 546 L140 539 L148 531
    L146 524 L154 519 L150 514 L160 508 L167 508 L175 501 L184 502
    L191 499 L200 503 L210 505 L214 511 L224 510 L229 518 L234 520
    L237 531 L232 541 L232 552 L227 565 L225 575 L216 584
    L234 590 L230 600 Q235 607 231 611 L260 635 L261 639 L248 641
    Q269 654 273 675 L273 698 Q281 706 282 727 L288 743
    Q306 760 306 783 L300 806 L300 867 L306 914 L310 977
    H177 L140 880 L129 819 L131 779 L112 753 L96 746 L87 729
    L83 699 L87 663 Q91 632 108 619 L126 607 L140 604 Z`],
  ['cliff-left', `
    M0 347 Q22 341 41 351 L69 351 Q92 351 87 375 L92 390
    L84 402 L97 413 L93 436 L103 458 L105 480 L114 496
    L104 520 L116 539 L112 560 L124 582 L114 615 L122 644
    L101 654 L83 654 L61 648 L31 644 L0 650 Z`],
  ['mid-clouds', `
    M0 0 H175 Q198 0 212 34 Q230 29 243 60 Q270 62 268 93
    Q303 99 303 123 Q301 139 278 154 Q307 152 296 178
    Q314 187 282 208 Q310 207 305 237 Q321 237 326 265
    Q342 271 351 301 Q376 302 386 330 Q434 336 424 355
    Q412 368 390 385 Q362 398 330 402 Q292 419 304 447
    Q332 450 315 482 Q348 486 321 523 Q342 546 310 567
    Q326 589 287 621 Q319 649 316 681 Q350 694 348 720
    L340 758 L150 780 L0 750 Z
    M736 372 Q719 375 719 392 Q695 383 689 406 Q675 409 681 428
    Q664 438 683 455 Q670 467 686 480 Q664 476 647 489
    Q639 480 638 495 Q602 486 596 533 Q575 532 574 549
    Q548 546 541 569 Q520 568 513 592 Q494 586 490 605
    Q462 612 451 637 Q424 634 419 651 Q395 650 387 673
    Q358 676 352 704 Q328 706 326 737 L320 977 H736 Z`],
];

await mkdir(output, { recursive: true });
const remaining = new Uint8Array(width * height).fill(255);
for (const [name, path] of [...cutouts, ['bg-sky-sea', null]]) {
  const mask = path && await sharp(Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><path fill="white" d="${path}"/></svg>`)).ensureAlpha().raw().toBuffer();
  const pixels = Buffer.from(data);
  let visible = 0;
  for (let index = 0; index < remaining.length; index++) {
    const alpha = mask ? Math.min(mask[index * 4 + 3], remaining[index]) : remaining[index];
    pixels[index * 4 + 3] = alpha;
    remaining[index] -= alpha;
    if (alpha > 0) visible++;
    else pixels.fill(0, index * 4, index * 4 + 3);
  }
  assert(visible > 10000 && visible < width * height, `${name} must be a nonempty cutout`);
  await sharp(pixels, { raw: { width, height, channels: 4 } }).png().toFile(fileURLToPath(new URL(`${name}.png`, output)));
  console.log(`${name}.png: ${visible} visible pixels`);
}
assert(remaining.every(alpha => alpha === 0), 'Every source pixel must belong to a layer');
