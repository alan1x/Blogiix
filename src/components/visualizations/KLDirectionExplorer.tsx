import { useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { dragHandlers, MotionFeatures, useHydrated, useSpringValue } from './figure';
import { divergence, logSdRange, logTarget, meanRange, peakMinimaAppear, peakMinimaWin, solve, type Direction, type Fit } from './kl-direction';
import type { LandscapeResult } from './kl-landscape.worker';

// One SVG, scaled by its viewBox: no JavaScript work while the page scrolls.
const rows: { direction: Direction; label: string; top: number }[] = [
  { direction: 'forward', label: 'Forward KL(p ‖ q)', top: 22 },
  { direction: 'reverse', label: 'Reverse KL(q ‖ p)', top: 182 },
];
const panelHeight = 120;
const density = { left: 4, right: 232, view: 5, max: 0.85 };
const land = { left: 252, right: 476 };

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

// Landscapes come from a worker, newest request wins, so dragging the separation never blocks a frame.
// Results are cached; the previous landscape stays on screen until the new one lands.
function useLandscape(separation: number) {
  const [landscape, setLandscape] = useState<LandscapeResult | null>(null);
  const worker = useRef<Worker>(null);
  const cache = useRef(new Map<number, LandscapeResult>());
  const queue = useRef({ busy: false, next: null as number | null });
  useEffect(() => {
    const instance = new Worker(new URL('./kl-landscape.worker.ts', import.meta.url), { type: 'module' });
    instance.onmessage = ({ data }: MessageEvent<LandscapeResult>) => {
      cache.current.set(data.separation, data);
      setLandscape(data);
      const { next } = queue.current;
      queue.current = { busy: next !== null, next: null };
      if (next !== null) instance.postMessage(next);
    };
    worker.current = instance;
    return () => instance.terminate();
  }, []);
  useEffect(() => {
    const cached = cache.current.get(separation);
    if (cached) setLandscape(cached);
    else if (queue.current.busy) queue.current.next = separation;
    else { queue.current.busy = true; worker.current!.postMessage(separation); }
  }, [separation]);
  return landscape;
}

// The fitted q glides to each new optimum instead of jumping.
function FitCurve({ fit, top }: { fit: Fit; top: number }) {
  const mean = useSpringValue(fit.mean);
  const logSd = useSpringValue(fit.logSd);
  const d = useTransform([mean, logSd], ([m, l]: number[]) => curve(gaussian({ mean: m, logSd: l }), top));
  return <m.path className="kl-fit" d={d} />;
}

function Explorer() {
  const id = useId();
  const [separation, setSeparation] = useState(2.5);
  const [start, setStart] = useState<Fit>({ mean: 1, logSd: 0 });
  const landscape = useLandscape(separation);
  const paths = useMemo(() => ({ forward: solve('forward', start, separation), reverse: solve('reverse', start, separation) }), [separation, start]);
  const contours = useMemo(() => landscape && Object.fromEntries(rows.map(({ direction, top }) => [direction, linesPath(landscape.scenes[direction].lines, top)])), [landscape]);
  const targets = useMemo(() => Object.fromEntries(rows.map(({ direction, top }) => [direction, curve(x => Math.exp(logTarget(x, separation)), top)])), [separation]);

  // Pressing a landscape moves the start there; the drag keeps following the pointer.
  const rowAt = (y: number) => rows.find(({ top }) => y >= top - 6 && y <= top + panelHeight + 6);
  const drag = dragHandlers(point => {
    const top = rowAt(point.y)?.top ?? (point.y < rows[1].top ? rows[0].top : rows[1].top);
    setStart({
      mean: Math.round(clamp(meanRange[0] + (point.x - land.left) / (land.right - land.left) * (meanRange[1] - meanRange[0]), [-3.5, 3.5]) * 10) / 10,
      logSd: clamp(logSdRange[0] + (top + panelHeight - point.y) / panelHeight * (logSdRange[1] - logSdRange[0]), logSdRange),
    });
  }, point => point.x >= land.left && rowAt(point.y) !== undefined);

  return <>
    <MotionFeatures>
      <svg viewBox="0 0 480 320" role="img" aria-labelledby={`${id}-desc`} {...drag}>
        <desc id={`${id}-desc`}>{`Peaks at ±${separation}. Forward KL settles at mean ${show(paths.forward.at(-1)!.mean)}, sd ${show(Math.exp(paths.forward.at(-1)!.logSd))}; reverse KL at mean ${show(paths.reverse.at(-1)!.mean)}, sd ${show(Math.exp(paths.reverse.at(-1)!.logSd))}.`}</desc>
        {rows.map(({ direction, label, top }) => {
          const path = paths[direction];
          const fit = path.at(-1)!;
          const bottom = top + panelHeight;
          return (
            <g key={direction}>
              <text className="kl-label" x={density.left} y={top - 8}>{label}</text>
              <text className="kl-value" x={land.right} y={top - 8} textAnchor="end">
                μ <tspan data-testid={`${direction}-mean`}>{show(fit.mean)}</tspan>  σ <tspan data-testid={`${direction}-sd`}>{show(Math.exp(fit.logSd))}</tspan>  KL <tspan data-testid={`${direction}-kl`}>{show(divergence(direction, fit, separation))}</tspan>
              </text>
              <line className="plot-axis" x1={density.left} x2={density.right} y1={bottom} y2={bottom} />
              <rect className="kl-frame" x={land.left} y={top} width={land.right - land.left} height={panelHeight} />
              <path className="kl-target" d={`${targets[direction]}L${density.right} ${bottom}L${density.left} ${bottom}Z`} />
              <FitCurve fit={fit} top={top} />
              {contours && <path className="kl-contour" d={contours[direction]} />}
              {landscape?.scenes[direction].minima.map((minimum, i) => (
                <path key={i} className="kl-minimum" d={`M${landX(minimum.mean) - 4} ${landY(minimum.logSd, top) - 4}l8 8m0 -8l-8 8`} />
              ))}
              <polyline className="kl-path" points={path.map(p => `${landX(p.mean).toFixed(1)},${landY(p.logSd, top).toFixed(1)}`).join(' ')} />
              {path.filter((_, i) => i % 10 === 0).map((p, i) => <circle key={i} className="kl-dot" cx={landX(p.mean)} cy={landY(p.logSd, top)} r="1.6" />)}
              <circle className="kl-dot" cx={landX(fit.mean)} cy={landY(fit.logSd, top)} r="3.5" />
              <circle className="kl-start" cx={landX(start.mean)} cy={landY(start.logSd, top)} r="6" />
              {[-2, 0, 2].map(mean => <text key={mean} className="kl-tick" x={landX(mean)} y={bottom + 12} textAnchor="middle">{mean}</text>)}
              <text className="kl-tick" x={land.right} y={bottom + 12} textAnchor="end">μ</text>
              {[0.5, 1, 2].map(sd => <text key={sd} className="kl-tick" x={land.left - 3} y={landY(Math.log(sd), top) + 4} textAnchor="end">{sd}</text>)}
              <text className="kl-tick" x={land.left - 3} y={top + 8} textAnchor="end">σ</text>
            </g>
          );
        })}
      </svg>
    </MotionFeatures>
    <div className="explorer-controls">
      <div className="explorer-control">
        <label htmlFor={`${id}-separation`}>Peak separation d <output aria-hidden="true">{separation.toFixed(2)}</output></label>
        <input id={`${id}-separation`} type="range" min="0.5" max="3" step="0.01" value={separation} list={`${id}-thresholds`} onChange={event => setSeparation(event.currentTarget.valueAsNumber)} />
        <datalist id={`${id}-thresholds`}><option value={peakMinimaAppear} /><option value={peakMinimaWin} /></datalist>
      </div>
      <div className="explorer-control">
        <label htmlFor={`${id}-start`}>Starting mean <output aria-hidden="true">{start.mean.toFixed(1)}</output></label>
        <input id={`${id}-start`} type="range" min="-3.5" max="3.5" step="0.1" value={start.mean} onChange={event => setStart({ ...start, mean: event.currentTarget.valueAsNumber })} />
      </div>
    </div>
  </>;
}

export default function KLDirectionExplorer() {
  const id = useId();
  const hydrated = useHydrated();
  return (
    <figure className="explorer kl-explorer" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header"><span className="explorer-equation">Forward and reverse KL</span></div>
      {hydrated ? <Explorer /> : <div className="kl-placeholder" />}
      <figcaption id={`${id}-caption`}>Same target, same Gaussian, opposite argument order. Right: contour lines of each objective over q's mean and spread, crosses at its minima, and the descent from the draggable ring.</figcaption>
    </figure>
  );
}
