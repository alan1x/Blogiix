// Contour lines and minima for one separation, computed off the main thread so the slider never waits.
import { contours } from 'd3-contour';
import { landscape, peakSd, solve, type Direction, type Fit } from './kl-direction';

export type LandscapeResult = { separation: number; scenes: Record<Direction, { lines: [number, number][][]; minima: Fit[] }> };
export const grid = { cols: 61, rows: 41 };

// Level lines in unit coordinates (0..1 across, 0..1 up). d3-contour closes rings along the grid
// border, so rings are split there and only true level lines remain.
function levelLines(direction: Direction, d: number) {
  const values = landscape(direction, d, grid.cols, grid.rows);
  const low = Math.min(...values);
  const onBorder = ([x, y]: number[]) => x <= 0 || y <= 0 || x >= grid.cols || y >= grid.rows;
  const lines: [number, number][][] = [];
  for (const { coordinates } of contours().size([grid.cols, grid.rows]).thresholds(Array.from({ length: 11 }, (_, k) => low + 0.01 * 2 ** k))(values)) {
    for (const ring of coordinates.flat()) {
      let run: [number, number][] = [];
      for (const point of ring) {
        if (onBorder(point)) { if (run.length > 1) lines.push(run); run = []; }
        else run.push([(point[0] - 0.5) / (grid.cols - 1), (point[1] - 0.5) / (grid.rows - 1)]);
      }
      if (run.length > 1) lines.push(run);
    }
  }
  return lines;
}

// Forward KL's only minimum is p's moments. Reverse KL's candidates are the centre and each peak:
// descend from each and merge, since below d_c the peak starts roll back to the centre.
function minima(direction: Direction, d: number) {
  const moments = { mean: 0, logSd: 0.5 * Math.log(peakSd ** 2 + d * d) };
  if (direction === 'forward') return [moments];
  const found: Fit[] = [];
  for (const start of [moments, { mean: -d, logSd: Math.log(peakSd) }, { mean: d, logSd: Math.log(peakSd) }]) {
    const end = solve(direction, start, d).at(-1)!;
    if (!found.some(f => Math.abs(f.mean - end.mean) < 0.05 && Math.abs(f.logSd - end.logSd) < 0.05)) found.push(end);
  }
  return found;
}

self.onmessage = ({ data: separation }: MessageEvent<number>) => {
  const scene = (direction: Direction) => ({ lines: levelLines(direction, separation), minima: minima(direction, separation) });
  self.postMessage({ separation, scenes: { forward: scene('forward'), reverse: scene('reverse') } } satisfies LandscapeResult);
};
