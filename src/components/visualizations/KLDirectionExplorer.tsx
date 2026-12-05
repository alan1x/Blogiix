import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useSvgDrag, useHydrated } from './figure';
import { divergence, logSdRange, logTarget, meanRange, type Direction, type Fit } from './kl-direction';
import type { FitRequest, WorkerResult } from './kl-landscape.worker';

// One SVG, scaled by its viewBox: no JavaScript work while the page scrolls.
const rows: { direction: Direction; label: string; top: number }[] = [
  { direction: 'forward', label: 'Forward KL(p ‖ q)', top: 22 },
  { direction: 'reverse', label: 'Reverse KL(q ‖ p)', top: 182 },
];
const panelHeight = 120;
const density = { left: 4, right: 232, view: 5, max: 0.85 };
const land = { left: 252, right: 476 };
const separationRange = [0.5, 3] as const;
const startingMeanRange = [-3.5, 3.5] as const;

const densityX = (x: number) => density.left + (x + density.view) / (2 * density.view) * (density.right - density.left);
const densityY = (y: number, top: number) => top + panelHeight - Math.min(y, density.max) / density.max * panelHeight;
const landX = (mean: number) => land.left + (mean - meanRange[0]) / (meanRange[1] - meanRange[0]) * (land.right - land.left);
const landY = (logSd: number, top: number) => top + panelHeight - (logSd - logSdRange[0]) / (logSdRange[1] - logSdRange[0]) * panelHeight;
const samples = Array.from({ length: 161 }, (_, i) => -density.view + i / 16);
const curve = (pdf: (x: number) => number, top: number) => samples.map((x, i) => `${i ? 'L' : 'M'}${densityX(x).toFixed(1)} ${densityY(pdf(x), top).toFixed(1)}`).join('');
const gaussian = ({ mean, logSd }: Fit) => (x: number) => Math.exp(-0.5 * ((x - mean) / Math.exp(logSd)) ** 2 - logSd) / Math.sqrt(2 * Math.PI);
// Contour lines arrive in unit coordinates (0..1 across, 0..1 up).
const linesPath = (lines: [number, number][][], top: number) => lines.map(line => line.map(([u, v], i) =>
  `${i ? 'L' : 'M'}${(land.left + u * (land.right - land.left)).toFixed(1)} ${(top + panelHeight - v * panelHeight).toFixed(1)}`).join('')).join('');
const show = (value: number) => (Math.abs(value) < 0.005 ? 0 : value).toFixed(2);
const clamp = (value: number, [low, high]: readonly [number, number]) => Math.min(high, Math.max(low, value));

// Drop intermediate positions when the pointer moves faster than the solver.
function useFits(separation: number, start: Fit) {
  const [result, setResult] = useState<WorkerResult | null>(null);
  const worker = useRef<Worker>(null);
  const queue = useRef({ busy: false, next: null as FitRequest | null });
  useEffect(() => {
    const instance = new Worker(new URL('./kl-landscape.worker.ts', import.meta.url), { type: 'module' });
    instance.onmessage = ({ data }: MessageEvent<WorkerResult>) => {
      setResult(data);
      const { next } = queue.current;
      queue.current = { busy: next !== null, next: null };
      if (next) instance.postMessage(next);
    };
    worker.current = instance;
    return () => {
      instance.terminate();
      worker.current = null;
      queue.current = { busy: false, next: null };
    };
  }, []);
  useEffect(() => {
    const request = { separation, start };
    if (queue.current.busy) queue.current.next = request;
    else { queue.current.busy = true; worker.current?.postMessage(request); }
  }, [separation, start]);
  // Replace the fit and its contours together, keeping the previous frame visible while calculating.
  return { descent: result?.descent, landscape: result?.landscape };
}

function Explorer() {
  const id = useId();
  const [separation, setSeparation] = useState(2.5);
  const [start, setStart] = useState<Fit>({ mean: 1, logSd: 0 });
  const [optimized, setOptimized] = useState<FitRequest | null>(null);
  const gesture = useRef<number | 'peak'>('peak');
  const { descent, landscape } = useFits(separation, start);
  const fitted = optimized?.separation === separation && optimized.start === start;
  const ready = descent?.separation === separation && descent.start.mean === start.mean && descent.start.logSd === start.logSd;
  const paths = useMemo(() => descent && Object.fromEntries(rows.map(({ direction, top }) => {
    const { fit, points, loss } = descent.paths[direction];
    return [direction, {
      fit, loss,
      curve: curve(gaussian(fit), top),
      trace: points.map(point => `${landX(point.mean).toFixed(1)},${landY(point.logSd, top).toFixed(1)}`).join(' '),
    }];
  })), [descent]);
  const contours = useMemo(() => landscape && Object.fromEntries(rows.map(({ direction, top }) => [direction, linesPath(landscape.scenes[direction].lines, top)])), [landscape]);
  const targets = useMemo(() => Object.fromEntries(rows.map(({ direction, top }) => [direction, curve(x => Math.exp(logTarget(x, separation)), top)])), [separation]);

  const initialCurves = useMemo(() => Object.fromEntries(rows.map(({ direction, top }) => [direction, curve(gaussian(start), top)])), [start]);

  const peakX = densityX(separation);
  const peakY = densityY(Math.exp(logTarget(separation, separation)), rows[0].top);
  const onPeak = ({ x, y }: DOMPoint) => Math.hypot(x - peakX, y - peakY) <= 24;
  const changeSeparation = (value: number) => setSeparation(Math.round(clamp(value, separationRange) * 100) / 100);
  const rowAt = (y: number) => rows.find(({ top }) => y >= top - 6 && y <= top + panelHeight + 6);
  const drag = useSvgDrag((point, pressed) => {
    if (pressed) {
      gesture.current = onPeak(point) ? 'peak' : rowAt(point.y)!.top;
      if (gesture.current === 'peak') return;
    }
    if (gesture.current === 'peak') {
      changeSeparation((point.x - density.left) / (density.right - density.left) * 2 * density.view - density.view);
      return;
    }
    setStart({
      mean: Math.round(clamp(meanRange[0] + (point.x - land.left) / (land.right - land.left) * (meanRange[1] - meanRange[0]), startingMeanRange) * 10) / 10,
      logSd: clamp(logSdRange[0] + (gesture.current + panelHeight - point.y) / panelHeight * (logSdRange[1] - logSdRange[0]), logSdRange),
    });
  }, point => onPeak(point) || (point.x >= land.left && rowAt(point.y) !== undefined));

  return <>
    <div className="explorer-plot">
      <svg viewBox="0 0 480 320" role="group" aria-labelledby={`${id}-desc`} {...drag}>
        <desc id={`${id}-desc`}>The solid Gaussian shows {fitted ? 'the fitted result' : 'the selected mean ' + start.mean.toFixed(1)}. Run gradient descent to compare forward and reverse KL for peaks at ±{separation}.</desc>
        {rows.map(({ direction, label, top }) => {
          const result = paths?.[direction];
          const displayedFit = fitted && result ? result.fit : start;
          const displayedLoss = fitted && result ? result.loss : divergence(direction, start, separation);
          const bottom = top + panelHeight;
          return (
            <g key={direction}>
              <text className="kl-label" x={density.left} y={top - 8}>{label}</text>
              <text className="kl-value" x={land.right} y={top - 8} textAnchor="end">
                μ <tspan data-testid={`${direction}-mean`}>{show(displayedFit.mean)}</tspan>  σ <tspan data-testid={`${direction}-sd`}>{show(Math.exp(displayedFit.logSd))}</tspan>  KL <tspan data-testid={`${direction}-kl`}>{show(displayedLoss)}</tspan>
              </text>
              <line className="plot-axis" x1={density.left} x2={density.right} y1={bottom} y2={bottom} />
              <rect className="kl-frame" x={land.left} y={top} width={land.right - land.left} height={panelHeight} />
              <path className="kl-target" d={`${targets[direction]}L${density.right} ${bottom}L${density.left} ${bottom}Z`} />
              {fitted && <path className="kl-initial" d={initialCurves[direction]} />}
              <path className="kl-fit" d={fitted && result ? result.curve : initialCurves[direction]} />
              {contours && <path className="kl-contour" d={contours[direction]} />}
              {landscape?.scenes[direction].minima.map((minimum, i) => (
                <path key={i} className="kl-minimum" d={`M${landX(minimum.mean) - 4} ${landY(minimum.logSd, top) - 4}l8 8m0 -8l-8 8`} />
              ))}
              {fitted && result && <g>
                <polyline className="kl-path" points={result.trace} />
                <circle className="kl-dot" cx={landX(result.fit.mean)} cy={landY(result.fit.logSd, top)} r="3.5" />
              </g>}
              <g className="kl-grip profile-node" tabIndex={direction === 'forward' ? 0 : undefined} role="group" aria-label="Descent starting point" aria-description="Use arrow keys to move the starting mean and spread."
                onKeyDown={event => {
                  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
                  event.preventDefault();
                  setStart({
                    mean: clamp(start.mean + (event.key === 'ArrowRight' ? 0.1 : event.key === 'ArrowLeft' ? -0.1 : 0), startingMeanRange),
                    logSd: clamp(start.logSd + (event.key === 'ArrowUp' ? 0.05 : event.key === 'ArrowDown' ? -0.05 : 0), logSdRange),
                  });
                }}>
                <circle cx={landX(start.mean)} cy={landY(start.logSd, top)} r="22" fill="transparent" />
                <circle className="profile-handle" cx={landX(start.mean)} cy={landY(start.logSd, top)} r="6" />
              </g>
              {[-2, 0, 2].map(mean => <text key={mean} className="kl-tick" x={landX(mean)} y={bottom + 12} textAnchor="middle">{mean}</text>)}
              <text className="kl-tick" x={land.right} y={bottom + 12} textAnchor="end">μ</text>
              {[0.5, 1, 2].map(sd => <text key={sd} className="kl-tick" x={land.left - 3} y={landY(Math.log(sd), top) + 4} textAnchor="end">{sd}</text>)}
              <text className="kl-tick" x={land.left - 3} y={top + 8} textAnchor="end">σ</text>
            </g>
          );
        })}
        <g className="kl-grip peak-grip" aria-hidden="true">
          <circle cx={peakX} cy={peakY} r="24" fill="transparent" />
          <circle className="profile-handle" cx={peakX} cy={peakY} r="6" />
        </g>
      </svg>
    </div>
    <div className="explorer-side explorer-controls">
      <div className="explorer-control">
        <label htmlFor={`${id}-separation`}>Peak separation <output aria-hidden="true">{separation.toFixed(2)}</output></label>
        <input id={`${id}-separation`} type="range" min={separationRange[0]} max={separationRange[1]} step="0.01" value={separation} onChange={event => changeSeparation(event.currentTarget.valueAsNumber)} />
      </div>
      <div className="explorer-control">
        <label htmlFor={`${id}-start`}>Starting mean <output aria-hidden="true">{start.mean.toFixed(1)}</output></label>
        <input id={`${id}-start`} type="range" min={startingMeanRange[0]} max={startingMeanRange[1]} step="0.1" value={Number(start.mean.toFixed(1))} onChange={event => setStart({ ...start, mean: event.currentTarget.valueAsNumber })} />
      </div>
      <button type="button" disabled={!ready} onClick={() => setOptimized({ separation, start })}>Run gradient descent</button>
    </div>
  </>;
}

export default function KLDirectionExplorer() {
  const id = useId();
  const hydrated = useHydrated();
  return (
    <figure className="explorer kl-explorer" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header"><span className="explorer-equation">Forward and reverse KL</span></div>
      {hydrated ? <Explorer /> : <div className="explorer-plot kl-placeholder" />}
      <figcaption id={`${id}-caption`}>Move the slider to place the black Gaussian. Run descent to see where each objective takes it. The dashed curve then preserves the starting distribution.</figcaption>
    </figure>
  );
}
