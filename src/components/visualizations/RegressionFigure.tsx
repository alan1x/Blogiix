import { useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import { useId, useState } from 'react';
import { dragHandlers, MotionFeatures, useHydrated, useSpringValue } from './figure';

// Nine well-behaved points and one outlier the reader drags. MSE (Gaussian likelihood) and
// MAE (Laplace likelihood) each fit a line; only the squared penalty lets the outlier pull hard.
type Point = [number, number];
type Line = { intercept: number; slope: number };
const base: Point[] = [[0.5, 1.6], [1.5, 1.9], [2.5, 2.7], [3.5, 2.8], [4.5, 3.6], [5.5, 3.7], [6.5, 4.5], [7.5, 4.6], [9.5, 5.9]];
const outlierX = 8.5;

const view = { left: 28, right: 470, top: 10, bottom: 250, xMax: 10, yMin: -2, yMax: 12 };
const toX = (x: number) => view.left + x / view.xMax * (view.right - view.left);
const toY = (y: number) => view.bottom - (y - view.yMin) / (view.yMax - view.yMin) * (view.bottom - view.top);
const fromY = (py: number) => view.yMin + (view.bottom - py) / (view.bottom - view.top) * (view.yMax - view.yMin);

function weightedFit(points: Point[], weights: number[]): Line {
  let [sw, sx, sy, sxx, sxy] = [0, 0, 0, 0, 0];
  points.forEach(([x, y], i) => { const w = weights[i]; sw += w; sx += w * x; sy += w * y; sxx += w * x * x; sxy += w * x * y; });
  const slope = (sw * sxy - sx * sy) / (sw * sxx - sx * sx);
  return { slope, intercept: (sy - slope * sx) / sw };
}
const leastSquares = (points: Point[]) => weightedFit(points, points.map(() => 1));
// Least absolute deviations by iteratively reweighted least squares: weight 1/|residual|.
function leastAbsolute(points: Point[]) {
  let line = leastSquares(points);
  for (let i = 0; i < 80; i++) line = weightedFit(points, points.map(([x, y]) => 1 / Math.max(1e-4, Math.abs(y - line.intercept - line.slope * x))));
  return line;
}

function AnimatedLine({ line, className }: { line: Line; className: string }) {
  const intercept = useSpringValue(line.intercept);
  const slope = useSpringValue(line.slope);
  const y1 = useTransform(intercept, toY);
  const y2 = useTransform([intercept, slope], ([a, b]: number[]) => toY(a + b * view.xMax));
  return <m.line className={className} x1={toX(0)} x2={toX(view.xMax)} y1={y1} y2={y2} />;
}

export default function RegressionFigure() {
  const id = useId();
  const hydrated = useHydrated();
  const [outlierY, setOutlierY] = useState(10.5);
  const points: Point[] = [...base, [outlierX, outlierY]];
  const outlierPy = useTransform(useSpringValue(outlierY), toY);
  const drag = dragHandlers(point => setOutlierY(Math.round(Math.min(11.5, Math.max(-1.5, fromY(point.y))) * 10) / 10));

  return (
    <figure className="explorer concept-figure concept-vertical" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header"><span className="explorer-equation">A spring and a pulley</span></div>
      <MotionFeatures>
        <svg viewBox="0 0 480 270" role="img" aria-label={`Outlier at y = ${outlierY.toFixed(1)}. The squared-error line tilts toward it; the absolute-error line stays with the other points.`} {...drag}>
          <line className="plot-axis" x1={view.left} x2={view.right} y1={view.bottom} y2={view.bottom} />
          {hydrated && <>
            <AnimatedLine className="concept-curve" line={leastSquares(points)} />
            <AnimatedLine className="concept-curve concept-curve-alt" line={leastAbsolute(points)} />
          </>}
          {base.map(([x, y]) => <circle key={x} className="concept-point" cx={toX(x)} cy={toY(y)} r="4" />)}
          <m.circle className="concept-handle" cx={toX(outlierX)} cy={hydrated ? outlierPy : toY(outlierY)} r="7" />
        </svg>
      </MotionFeatures>
      <div className="explorer-control">
        <label htmlFor={`${id}-outlier`}>Outlier height <output aria-hidden="true">{outlierY.toFixed(1)}</output></label>
        <input id={`${id}-outlier`} type="range" min="-1.5" max="11.5" step="0.1" value={outlierY} disabled={!hydrated} onChange={event => setOutlierY(event.currentTarget.valueAsNumber)} />
      </div>
      <figcaption id={`${id}-caption`}>Drag the hollow point. The solid squared-error line tilts toward it, pulled harder the farther it goes; the dashed absolute-error line stays with the other nine points.</figcaption>
    </figure>
  );
}
