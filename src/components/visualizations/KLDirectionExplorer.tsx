import * as m from 'motion/react-m';
import { useTransform } from 'motion/react';
import { MotionFeatures } from './MotionFeatures';
import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useSpringValue } from './useSpringValue';
import { divergence, logSdRange, logTarget, meanRange, peakMinimaAppear, peakMinimaWin, solve, type Direction, type Fit } from './kl-direction';
import type { LandscapeResult } from './kl-landscape.worker';

// The fitted q glides to each new optimum instead of jumping.
function FitCurve({ fit, top }: { fit: Fit; top: number }) {
  const mean = useSpringValue(fit.mean);
  const logSd = useSpringValue(fit.logSd);
  const d = useTransform([mean, logSd], ([m, l]: number[]) => curve(gaussian({ mean: m, logSd: l }), top));
  return <m.path className="kl-fit" d={d} />;
}

// One SVG, scaled by its viewBox: no resize observers and no JavaScript work while the page scrolls.
const rows: { direction: Direction; label: string; top: number }[] = [
  { direction: 'forward', label: 'Forward KL(p ‖ q)', top: 22 },
  { direction: 'reverse', label: 'Reverse KL(q ‖ p)', top: 182 },
];
const panelHeight = 120;
const density = { left: 4, right: 232, view: 5, max: 0.85 };
const land = { left: 252, right: 476 };
const dotEvery = 10;

const densityX = (x: number) => density.left + (x + density.view) / (2 * density.view) * (density.right - density.left);
const densityY = (y: number, top: number) => top + panelHeight - Math.min(y, density.max) / density.max * panelHeight;
const landX = (mean: number) => land.left + (mean - meanRange[0]) / (meanRange[1] - meanRange[0]) * (land.right - land.left);
const landY = (logSd: number, top: number) => top + panelHeight - (logSd - logSdRange[0]) / (logSdRange[1] - logSdRange[0]) * panelHeight;
const samples = Array.from({ length: 161 }, (_, i) => -density.view + i / 16);
const curve = (pdf: (x: number) => number, top: number) => samples.map((x, i) => `${i ? 'L' : 'M'}${densityX(x).toFixed(1)} ${densityY(pdf(x), top).toFixed(1)}`).join('');
const gaussian = ({ mean, logSd }: Fit) => (x: number) => Math.exp(-0.5 * ((x - mean) / Math.exp(logSd)) ** 2 - logSd) / Math.sqrt(2 * Math.PI);
const show = (value: number) => (Math.abs(value) < 0.005 ? 0 : value).toFixed(2);
const clamp = (value: number, [low, high]: readonly [number, number]) => Math.min(high, Math.max(low, value));

const linesPath = (lines: [number, number][][], top: number) => lines.map(line => line.map(([u, v], i) =>
  `${i ? 'L' : 'M'}${(land.left + u * (land.right - land.left)).toFixed(1)} ${(top + panelHeight - v * panelHeight).toFixed(1)}`).join('')).join('');

// Landscapes come from a worker, newest request wins, so dragging the separation never blocks a frame.
// Results are cached; until a new one lands the previous landscape stays on screen.
function useLandscape(separation: number, enabled: boolean) {
  const [results, setResults] = useState(() => new Map<number, LandscapeResult>());
  const [shown, setShown] = useState<LandscapeResult | null>(null);
  const worker = useRef<{ instance: Worker; busy: boolean; queued: number | null } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const instance = new Worker(new URL('./kl-landscape.worker.ts', import.meta.url), { type: 'module' });
    const state = { instance, busy: false, queued: null as number | null };
    instance.onmessage = ({ data }: MessageEvent<LandscapeResult>) => {
      setResults(previous => new Map(previous).set(data.separation, data));
      setShown(data);
      if (state.queued !== null && state.queued !== data.separation) { instance.postMessage(state.queued); state.queued = null; }
      else { state.busy = false; state.queued = null; }
    };
    worker.current = state;
    return () => instance.terminate();
  }, [enabled]);
  useEffect(() => {
    const state = worker.current;
    if (!state) return;
    const cached = results.get(separation);
    if (cached) { setShown(cached); return; }
    if (state.busy) state.queued = separation;
    else { state.busy = true; state.instance.postMessage(separation); }
  }, [separation, enabled]);
  return shown;
}

export default function KLDirectionExplorer() {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [separation, setSeparation] = useState(2.5);
  const [start, setStart] = useState<Fit>({ mean: 1, logSd: 0 });
  // Geometry is drawn only in the browser: server and browser floats differ in the last digits.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const paths = useMemo(() => ({ forward: solve('forward', start, separation), reverse: solve('reverse', start, separation) }), [separation, start]);
  const field = useLandscape(separation, ready);
  const contourPaths = useMemo(() => field && Object.fromEntries(rows.map(({ direction, top }) => [direction, linesPath(field.scenes[direction].lines, top)])) as Record<Direction, string>, [field]);
  const targets = useMemo(() => Object.fromEntries(rows.map(({ direction, top }) => [direction, curve(x => Math.exp(logTarget(x, separation)), top)])) as Record<Direction, string>, [separation]);

  const pickStart = (event: PointerEvent<SVGSVGElement>) => {
    if (event.type === 'pointermove' && !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    const row = rows.find(({ top }) => point.y >= top - 6 && point.y <= top + panelHeight + 6);
    if (event.type === 'pointerdown') {
      if (!row || point.x < land.left) return;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const top = row?.top ?? (point.y < rows[1].top ? rows[0].top : rows[1].top);
    setStart({
      mean: Math.round(clamp(meanRange[0] + (point.x - land.left) / (land.right - land.left) * (meanRange[1] - meanRange[0]), [-3.5, 3.5]) * 10) / 10,
      logSd: clamp(logSdRange[0] + (top + panelHeight - point.y) / panelHeight * (logSdRange[1] - logSdRange[0]), logSdRange),
    });
  };

  return (
    <figure className="explorer kl-explorer" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header"><span className="explorer-equation">Forward and reverse KL</span></div>
      <MotionFeatures>
      <svg ref={svg} viewBox="0 0 480 320" role="img" aria-labelledby={`${id}-desc`} onPointerDown={pickStart} onPointerMove={pickStart}>
        <desc id={`${id}-desc`}>{ready
          ? `Peaks at ±${separation}. Forward KL settles at mean ${show(paths.forward.at(-1)!.mean)}, sd ${show(Math.exp(paths.forward.at(-1)!.logSd))}; reverse KL at mean ${show(paths.reverse.at(-1)!.mean)}, sd ${show(Math.exp(paths.reverse.at(-1)!.logSd))}.`
          : 'Forward KL fits one Gaussian across both peaks; reverse KL fits one peak.'}</desc>
        {rows.map(({ direction, label, top }) => {
          const path = paths[direction];
          const fit = path.at(-1)!;
          const bottom = top + panelHeight;
          return (
            <g key={direction}>
              <text className="kl-label" x={density.left} y={top - 8}>{label}</text>
              {ready && <text className="kl-value" x={land.right} y={top - 8} textAnchor="end">
                μ <tspan data-testid={`${direction}-mean`}>{show(fit.mean)}</tspan>  σ <tspan data-testid={`${direction}-sd`}>{show(Math.exp(fit.logSd))}</tspan>  KL <tspan data-testid={`${direction}-kl`}>{show(divergence(direction, fit, separation))}</tspan>
              </text>}
              <line className="plot-axis" x1={density.left} x2={density.right} y1={bottom} y2={bottom} />
              <rect className="kl-frame" x={land.left} y={top} width={land.right - land.left} height={panelHeight} />
              {ready && <>
                <path className="kl-target" d={`${targets[direction]}L${density.right} ${bottom}L${density.left} ${bottom}Z`} />
                <FitCurve fit={fit} top={top} />
                {contourPaths && <path className="kl-contour" d={contourPaths[direction]} />}
                {field?.scenes[direction].minima.map((m, i) => (
                  <path key={i} className="kl-minimum" d={`M${landX(m.mean) - 4} ${landY(m.logSd, top) - 4}l8 8m0 -8l-8 8`} />
                ))}
                <polyline className="kl-path" points={path.map(p => `${landX(p.mean).toFixed(1)},${landY(p.logSd, top).toFixed(1)}`).join(' ')} />
                {path.filter((_, i) => i % dotEvery === 0).map((p, i) => <circle key={i} className="kl-iterate" cx={landX(p.mean)} cy={landY(p.logSd, top)} r="1.6" />)}
                <circle className="kl-end" cx={landX(fit.mean)} cy={landY(fit.logSd, top)} r="3.5" />
                <circle className="kl-start" cx={landX(start.mean)} cy={landY(start.logSd, top)} r="6" />
              </>}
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
          <input id={`${id}-separation`} type="range" min="0.5" max="3" step="0.01" value={separation} list={`${id}-thresholds`} disabled={!ready} onChange={event => setSeparation(event.currentTarget.valueAsNumber)} />
          <datalist id={`${id}-thresholds`}><option value={peakMinimaAppear} /><option value={peakMinimaWin} /></datalist>
        </div>
        <div className="explorer-control">
          <label htmlFor={`${id}-start`}>Starting mean <output aria-hidden="true">{start.mean.toFixed(1)}</output></label>
          <input id={`${id}-start`} type="range" min="-3.5" max="3.5" step="0.1" value={start.mean} disabled={!ready} onChange={event => setStart({ ...start, mean: event.currentTarget.valueAsNumber })} />
        </div>
      </div>
      <figcaption id={`${id}-caption`}>Same target, same Gaussian, opposite argument order. Right: contour lines of each objective over q's mean and spread, crosses at its minima, and the descent from the draggable ring.</figcaption>
    </figure>
  );
}
