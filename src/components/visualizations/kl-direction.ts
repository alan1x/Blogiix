// One Gaussian q = N(μ, σ²) fitted to p = ½N(−d, s²) + ½N(d, s²) by gradient descent on (μ, ln σ).
// Values and gradients are analytic up to one expectation over ε ~ N(0, 1), taken by quadrature.
// scripts/verify-kl-direction.py checks the same optima independently with SciPy.
export const peakSd = 0.5;
export const meanRange = [-4, 4] as const;
export const logSdRange = [Math.log(0.2), Math.log(3.5)] as const;
// Reverse KL: one-peak minima appear at d_c and become the global minimum at d_g (SciPy, s = ½).
export const peakMinimaAppear = 1.21;
export const peakMinimaWin = 1.4;

export type Direction = 'forward' | 'reverse';
export type Fit = { mean: number; logSd: number };

const s2 = peakSd ** 2;
const nodes = Array.from({ length: 241 }, (_, i) => -6 + i * 0.05);
const rawWeights = nodes.map(e => Math.exp(-0.5 * e * e));
const weightSum = rawWeights.reduce((a, b) => a + b, 0);
const weights = rawWeights.map(w => w / weightSum);
const expect = (f: (e: number) => number) => nodes.reduce((sum, e, i) => sum + weights[i] * f(e), 0);

export function logTarget(x: number, d: number) {
  const a = -((x + d) ** 2) / (2 * s2);
  const b = -((x - d) ** 2) / (2 * s2);
  const top = Math.max(a, b);
  return top + Math.log(0.5 * (Math.exp(a - top) + Math.exp(b - top))) - 0.5 * Math.log(2 * Math.PI * s2);
}

// ∂ₓ ln p: each peak pulls x toward itself, weighted by its responsibility r(x) = sigmoid(2dx/s²).
const score = (x: number, d: number) => {
  const right = 1 / (1 + Math.exp(-2 * d * x / s2));
  return (right * (d - x) + (1 - right) * (-d - x)) / s2;
};

const entropies = new Map<number, number>();
// H(p); by symmetry it equals the expectation of −ln p under one component.
const entropy = (d: number) => {
  if (!entropies.has(d)) entropies.set(d, -expect(e => logTarget(d + peakSd * e, d)));
  return entropies.get(d)!;
};

export function divergence(direction: Direction, { mean, logSd }: Fit, d: number) {
  const sd = Math.exp(logSd);
  if (direction === 'forward') return -entropy(d) + (s2 + d * d + mean * mean) / (2 * sd * sd) + logSd + 0.5 * Math.log(2 * Math.PI);
  return -logSd - 0.5 * Math.log(2 * Math.PI * Math.E) - expect(e => logTarget(mean + sd * e, d));
}

export function gradient(direction: Direction, { mean, logSd }: Fit, d: number): Fit {
  const variance = Math.exp(2 * logSd);
  if (direction === 'forward') return { mean: mean / variance, logSd: 1 - (s2 + d * d + mean * mean) / variance };
  const sd = Math.sqrt(variance);
  return {
    mean: -expect(e => score(mean + sd * e, d)),
    logSd: -1 - sd * expect(e => e * score(mean + sd * e, d)),
  };
}

const clamp = (value: number, [low, high]: readonly [number, number]) => Math.min(high, Math.max(low, value));

// Plain gradient descent: the path follows the landscape's steepest direction, with no momentum to hide it.
export function solve(direction: Direction, start: Fit, d: number, { rate = 0.08, maxSteps = 4000 } = {}) {
  const path = [start];
  let fit = start;
  for (let step = 0; step < maxSteps; step++) {
    const g = gradient(direction, fit, d);
    fit = { mean: clamp(fit.mean - rate * g.mean, meanRange), logSd: clamp(fit.logSd - rate * g.logSd, logSdRange) };
    path.push(fit);
    if (Math.hypot(g.mean, g.logSd) < 1e-5) break;
  }
  return path;
}

// Objective on a cols × rows grid of (μ, ln σ) nodes, row-major from the lowest σ, as d3-contour expects.
export function landscape(direction: Direction, d: number, cols: number, rows: number) {
  const values: number[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    values.push(divergence(direction, {
      mean: meanRange[0] + i / (cols - 1) * (meanRange[1] - meanRange[0]),
      logSd: logSdRange[0] + j / (rows - 1) * (logSdRange[1] - logSdRange[0]),
    }, d));
  }
  return values;
}
