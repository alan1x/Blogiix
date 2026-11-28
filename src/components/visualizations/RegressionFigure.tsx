import * as m from 'motion/react-m';
import { useTransform } from 'motion/react';
import { MotionFeatures } from './MotionFeatures';
import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useSpringValue } from './useSpringValue';

// Nine well-behaved points and one outlier the reader drags. MSE (Gaussian likelihood) and
// MAE (Laplace likelihood) each fit a line; only the squared penalty lets the outlier pull hard.
const base: [number, number][] = [[0.5, 1.6], [1.5, 1.9], [2.5, 2.7], [3.5, 2.8], [4.5, 3.6], [5.5, 3.7], [6.5, 4.5], [7.5, 4.6], [9.5, 5.9]];
const outlierX = 8.5;
const view = { left: 28, right: 470, top: 10, bottom: 250, xMax: 10, yMin: -2, yMax: 12 };
const toX = (x: number) => view.left + x / view.xMax * (view.right - view.left);
const toY = (y: number) => view.bottom - (y - view.yMin) / (view.yMax - view.yMin) * (view.bottom - view.top);
const fromY = (py: number) => view.yMin + (view.bottom - py) / (view.bottom - view.top) * (view.yMax - view.yMin);

type Line = { intercept: number; slope: number };
function weightedFit(points: [number, number][], weights: number[]): Line {
  let [sw, sx, sy, sxx, sxy] = [0, 0, 0, 0, 0];
  points.forEach(([x, y], i) => { const w = weights[i]; sw += w; sx += w * x; sy += w * y; sxx += w * x * x; sxy += w * x * y; });
  const slope = (sw * sxy - sx * sy) / (sw * sxx - sx * sx);
  return { slope, intercept: (sy - slope * sx) / sw };
}
const leastSquares = (points: [number, number][]) => weightedFit(points, points.map(() => 1));
// Least absolute deviations by iteratively reweighted least squares: weight 1/|residual|.
function leastAbsolute(points: [number, number][]) {
  let line = leastSquares(points);
  for (let i = 0; i < 80; i++) line = weightedFit(points, points.map(([x, y]) => 1 / Math.max(1e-4, Math.abs(y - line.intercept - line.slope * x))));
  return line;
}

function useAnimatedLine(line: Line) {
  const intercept = useSpringValue(line.intercept);
  const slope = useSpringValue(line.slope);
  return {
    y1: useTransform([intercept, slope], ([a]: number[]) => toY(a)),
    y2: useTransform([intercept, slope], ([a, b]: number[]) => toY(a + b * view.xMax)),
  };
}

export default function RegressionFigure() {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [outlierY, setOutlierY] = useState(10.5);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const points = useMemo(() => [...base, [outlierX, outlierY] as [number, number]], [outlierY]);
  const mse = useAnimatedLine(leastSquares(points));
  const mae = useAnimatedLine(leastAbsolute(points));
  const outlierPy = useTransform(useSpringValue(outlierY), toY);

  const drag = (event: PointerEvent<SVGSVGElement>) => {
    if (event.type === 'pointermove' && !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    if (event.type === 'pointerdown') event.currentTarget.setPointerCapture(event.pointerId);
    const y = fromY(new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()).y);
    setOutlierY(Math.round(Math.min(11.5, Math.max(-1.5, y)) * 10) / 10);
  };

  return (
    <figure className="explorer concept-figure concept-vertical" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header"><span className="explorer-equation">A spring and a pulley</span></div>
      <MotionFeatures>
      <svg ref={svg} viewBox="0 0 480 270" role="img" aria-label={`Outlier at y = ${outlierY.toFixed(1)}. The squared-error line tilts toward it; the absolute-error line stays with the other points.`} onPointerDown={drag} onPointerMove={drag}>
        <line className="plot-axis" x1={view.left} x2={view.right} y1={view.bottom} y2={view.bottom} />
        {ready && <>
          <m.line className="concept-curve" x1={toX(0)} x2={toX(view.xMax)} y1={mse.y1} y2={mse.y2} />
          <m.line className="concept-curve concept-curve-alt" x1={toX(0)} x2={toX(view.xMax)} y1={mae.y1} y2={mae.y2} />
        </>}
        {base.map(([x, y]) => <circle key={x} className="concept-point" cx={toX(x)} cy={toY(y)} r="4" />)}
        <m.circle className="concept-handle" cx={toX(outlierX)} cy={ready ? outlierPy : toY(outlierY)} r="7" />
      </svg>
      </MotionFeatures>
      <div className="explorer-control">
        <label htmlFor={`${id}-outlier`}>Outlier height <output aria-hidden="true">{outlierY.toFixed(1)}</output></label>
        <input id={`${id}-outlier`} type="range" min="-1.5" max="11.5" step="0.1" value={outlierY} disabled={!ready} onChange={event => setOutlierY(event.currentTarget.valueAsNumber)} />
      </div>
      <figcaption id={`${id}-caption`}>Drag the hollow point. The solid squared-error line tilts toward it, pulled harder the farther it goes; the dashed absolute-error line stays with the other nine points.</figcaption>
    </figure>
  );
}
