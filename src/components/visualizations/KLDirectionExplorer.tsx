import { contours } from 'd3-contour';
import { Coordinates, Mafs, MovablePoint, Point, Polygon, Polyline, Text } from 'mafs';
import 'mafs/core.css';
import { memo, useDeferredValue, useEffect, useId, useMemo, useState } from 'react';
import { divergence, landscape, logSdRange, logTarget, meanRange, peakMinimaAppear, peakMinimaWin, peakSd, solve, type Direction, type Fit } from './kl-direction';

type Vec = [number, number];
const directions: { direction: Direction; label: string }[] = [
  { direction: 'forward', label: 'Forward KL(p ‖ q)' },
  { direction: 'reverse', label: 'Reverse KL(q ‖ p)' },
];
const grid = { cols: 61, rows: 41 };
const playMs = 2500;
const height = 130;
const densityTop = 0.85;
const ink = 'var(--ink)';
const muted = 'var(--muted)';
const show = (value: number) => (Math.abs(value) < 0.005 ? 0 : value).toFixed(2);
const clamp = (value: number, [low, high]: readonly [number, number]) => Math.min(high, Math.max(low, value));
const samples = Array.from({ length: 161 }, (_, i) => -5 + i / 16);
const densityPoints = (pdf: (x: number) => number): Vec[] => samples.map(x => [x, Math.min(pdf(x), densityTop)]);
const gaussian = ({ mean, logSd }: Fit) => (x: number) => Math.exp(-0.5 * ((x - mean) / Math.exp(logSd)) ** 2 - logSd) / Math.sqrt(2 * Math.PI);

// d3-contour closes every ring along the grid border; split rings there so only true level lines are drawn.
function contourLines(values: number[]) {
  const low = Math.min(...values);
  const levels = Array.from({ length: 11 }, (_, k) => low + 0.01 * 2 ** k);
  const onBorder = ([x, y]: number[]) => x <= 0 || y <= 0 || x >= grid.cols || y >= grid.rows;
  const toWorld = ([x, y]: number[]): Vec => [
    clamp(meanRange[0] + (x - 0.5) / (grid.cols - 1) * (meanRange[1] - meanRange[0]), meanRange),
    clamp(logSdRange[0] + (y - 0.5) / (grid.rows - 1) * (logSdRange[1] - logSdRange[0]), logSdRange),
  ];
  const lines: Vec[][] = [];
  for (const { coordinates } of contours().size([grid.cols, grid.rows]).thresholds(levels)(values)) {
    for (const ring of coordinates.flat()) {
      let run: Vec[] = [];
      for (const point of ring) {
        if (onBorder(point)) { if (run.length > 1) lines.push(run); run = []; }
        else run.push(toWorld(point));
      }
      if (run.length > 1) lines.push(run);
    }
  }
  return lines;
}

// Landscapes depend only on the separation; cache them so revisiting a slider value is free.
const lineCache = new Map<string, Vec[][]>();
const levelLines = (direction: Direction, separation: number) => {
  const key = `${direction}:${separation}`;
  if (!lineCache.has(key)) lineCache.set(key, contourLines(landscape(direction, separation, grid.cols, grid.rows)));
  return lineCache.get(key)!;
};

// Everything that does not move during the descent is memoised, so animation frames redraw only the path and points.
const LandscapeLayer = memo(function LandscapeLayer({ direction, separation }: { direction: Direction; separation: number }) {
  return <>
    <Coordinates.Cartesian subdivisions={false} xAxis={{ axis: false, lines: 2, labels: false }} yAxis={{ axis: false, lines: Math.log(2), labels: false }} />
    {levelLines(direction, separation).map((line, i) => <Polyline key={i} points={line} color={muted} weight={1} />)}
    {[-2, 0, 2].map(mean => <Text key={mean} x={mean} y={logSdRange[0] + 0.18} attach="n" attachDistance={3} size={11} color={muted}>{mean}</Text>)}
    <Text x={meanRange[1]} y={logSdRange[0] + 0.18} attach="nw" attachDistance={3} size={11} color={muted}>μ</Text>
    {[0.5, 1, 2].map(sd => <Text key={sd} x={meanRange[0]} y={Math.log(sd)} attach="e" attachDistance={3} size={11} color={muted}>{`σ ${sd}`}</Text>)}
  </>;
});

const TargetLayer = memo(function TargetLayer({ separation }: { separation: number }) {
  return <>
    <Polygon points={[[-5, 0], ...densityPoints(x => Math.exp(logTarget(x, separation))), [5, 0]]} color={muted} fillOpacity={0.18} weight={1} />
    <Polyline points={[[-5, 0], [5, 0]]} color={muted} weight={1} />
  </>;
});

export default function KLDirectionExplorer() {
  const id = useId();
  const [separation, setSeparation] = useState(2.5);
  // Heavy work follows a deferred copy, so the slider thumb never waits for a landscape.
  const settled = useDeferredValue(separation);
  const [start, setStart] = useState<Fit>({ mean: 1, logSd: 0 });
  // progress ∈ [0, 1] indexes each path by fraction, so both descents finish together whatever their length.
  const [progress, setProgress] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);

  const paths = useMemo(() => ({ forward: solve('forward', start, settled), reverse: solve('reverse', start, settled) }), [settled, start]);
  const step = (direction: Direction) => Math.round(progress * (paths[direction].length - 1));

  const play = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setProgress(0);
    setPlaying(true);
  };
  useEffect(() => { setReady(true); play(); }, []);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let begin: number | undefined;
    const tick = (now: number) => {
      begin ??= now;
      const next = clamp((now - begin) / playMs, [0, 1]);
      setProgress(next);
      if (next < 1) frame = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  // Like the Distill momentum article, inputs redraw the whole trajectory at once; only Replay animates.
  const settle = () => { setPlaying(false); setProgress(1); };
  const moveStart = ([mean, logSd]: Vec) => { settle(); setStart({ mean: Math.round(clamp(mean, [-3.5, 3.5]) * 10) / 10, logSd: clamp(logSd, logSdRange) }); };
  const regime = settled < peakMinimaAppear
    ? 'one reverse-KL valley, at the centre'
    : settled < peakMinimaWin ? 'one-peak valleys exist, the centre is still cheapest' : 'one-peak valleys are cheapest; the centre survives as a local minimum';

  return (
    <figure className="explorer kl-explorer" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header">
        <span className="explorer-equation">Forward and reverse KL</span>
        <button type="button" disabled={!ready} onClick={() => playing ? settle() : play()}>{playing ? 'Skip to end' : 'Replay descent'}</button>
      </div>
      {directions.map(({ direction, label }) => {
        const fit = paths[direction][step(direction)];
        return (
          <section key={direction} className="kl-row" aria-label={label}>
            <p className="kl-readout">
              <span>{label}</span>
              {ready && <span>= <output data-testid={`${direction}-kl`}>{show(divergence(direction, fit, settled))}</output> nats · μ = <output data-testid={`${direction}-mean`}>{show(fit.mean)}</output>, σ = {show(Math.exp(fit.logSd))}</span>}
            </p>
            <div className="kl-views">
              <div className="kl-view" aria-hidden="true">
                <Mafs height={height} pan={false} zoom={false} preserveAspectRatio={false} viewBox={{ x: [-5, 5], y: [-0.06, densityTop], padding: 0 }}>
                  <TargetLayer separation={settled} />
                  <Polyline points={densityPoints(gaussian(fit))} color={ink} weight={2.5} />
                </Mafs>
              </div>
              <div className="kl-view kl-landscape">
                <Mafs height={height} pan={false} zoom={false} preserveAspectRatio={false} viewBox={{ x: [...meanRange], y: [...logSdRange], padding: 0 }}
                  onClick={point => moveStart(point as Vec)}>
                  <LandscapeLayer direction={direction} separation={settled} />
                  <Polyline points={paths[direction].slice(0, step(direction) + 1).map(p => [p.mean, p.logSd] as Vec)} color={ink} weight={2} />
                  <Point x={fit.mean} y={fit.logSd} color={ink} />
                  <MovablePoint point={[start.mean, start.logSd]} onMove={point => moveStart(point as Vec)} color={ink} />
                </Mafs>
              </div>
            </div>
          </section>
        );
      })}
      <div className="explorer-controls">
        <div className="explorer-control">
          <label htmlFor={`${id}-separation`}>Peak separation d <output aria-hidden="true">{separation.toFixed(2)}</output></label>
          <input id={`${id}-separation`} type="range" min="0.5" max="3" step="0.01" value={separation} list={`${id}-thresholds`} disabled={!ready} onChange={event => { settle(); setSeparation(event.currentTarget.valueAsNumber); }} />
          <datalist id={`${id}-thresholds`}><option value={peakMinimaAppear} /><option value={peakMinimaWin} /></datalist>
        </div>
        <div className="explorer-control">
          <label htmlFor={`${id}-start`}>Starting mean <output aria-hidden="true">{start.mean.toFixed(1)}</output></label>
          <input id={`${id}-start`} type="range" min="-3.5" max="3.5" step="0.1" value={start.mean} disabled={!ready} onChange={event => moveStart([event.currentTarget.valueAsNumber, start.logSd])} />
        </div>
        <div className="explorer-control kl-scrub">
          <label htmlFor={`${id}-progress`}>Descent progress <output aria-hidden="true">{Math.round(progress * 100)}%</output></label>
          <input id={`${id}-progress`} type="range" min="0" max="1" step="0.001" value={progress} disabled={!ready} onChange={event => { setPlaying(false); setProgress(event.currentTarget.valueAsNumber); }} />
        </div>
      </div>
      <p className="kl-regime" aria-live="polite">d / s = {(settled / peakSd).toFixed(2)}: {regime}.</p>
      <figcaption id={`${id}-caption`}>Left: target p (shaded) and the Gaussian q. Right: each objective's contour lines over q's mean μ and log standard deviation, with the full gradient-descent path. Drag the start point, or click a landscape, and the path redraws instantly; Replay animates it, and the progress slider steps through it. Slider ticks mark d = {peakMinimaAppear}, where one-peak reverse-KL valleys appear, and d = {peakMinimaWin}, where they become the global minimum.</figcaption>
    </figure>
  );
}
