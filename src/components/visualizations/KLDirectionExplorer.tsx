import { contours } from 'd3-contour';
import { Coordinates, Mafs, MovablePoint, Plot, Point, Polygon, Polyline, Text } from 'mafs';
import 'mafs/core.css';
import { useEffect, useId, useMemo, useState } from 'react';
import { divergence, landscape, logSdRange, logTarget, meanRange, peakMinimaAppear, peakMinimaWin, peakSd, solve, type Direction, type Fit } from './kl-direction';

const directions: { direction: Direction; label: string }[] = [
  { direction: 'forward', label: 'Forward KL(p ‖ q)' },
  { direction: 'reverse', label: 'Reverse KL(q ‖ p)' },
];
const grid = { cols: 61, rows: 41 };
const playMs = 3000;
const ink = 'var(--ink)';
const muted = 'var(--muted)';
const show = (value: number) => (Math.abs(value) < 0.005 ? 0 : value).toFixed(2);
const clamp = (value: number, [low, high]: readonly [number, number]) => Math.min(high, Math.max(low, value));
const gaussian = ({ mean, logSd }: Fit) => (x: number) => Math.exp(-0.5 * ((x - mean) / Math.exp(logSd)) ** 2 - logSd) / Math.sqrt(2 * Math.PI);
const samples = Array.from({ length: 201 }, (_, i) => -5 + i * 0.05);

// d3-contour returns rings in grid units with node i at i + 0.5; map them back to (μ, ln σ).
function contourRings(values: number[]) {
  const low = Math.min(...values);
  const levels = Array.from({ length: 11 }, (_, k) => low + 0.01 * 2 ** k);
  const toWorld = ([x, y]: number[]): [number, number] => [
    clamp(meanRange[0] + (x - 0.5) / (grid.cols - 1) * (meanRange[1] - meanRange[0]), meanRange),
    clamp(logSdRange[0] + (y - 0.5) / (grid.rows - 1) * (logSdRange[1] - logSdRange[0]), logSdRange),
  ];
  return contours().size([grid.cols, grid.rows]).thresholds(levels)(values)
    .flatMap(({ coordinates }) => coordinates.flatMap(polygon => polygon.map(ring => ring.map(toWorld))));
}

export default function KLDirectionExplorer() {
  const id = useId();
  const [separation, setSeparation] = useState(2.5);
  const [start, setStart] = useState<Fit>({ mean: 1, logSd: 0 });
  // progress ∈ [0, 1] indexes each path by fraction, so both descents finish together whatever their length.
  const [progress, setProgress] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);

  const paths = useMemo(() => ({ forward: solve('forward', start, separation), reverse: solve('reverse', start, separation) }), [separation, start]);
  const rings = useMemo(() => ({
    forward: contourRings(landscape('forward', separation, grid.cols, grid.rows)),
    reverse: contourRings(landscape('reverse', separation, grid.cols, grid.rows)),
  }), [separation]);
  const at = (direction: Direction) => paths[direction][Math.round(progress * (paths[direction].length - 1))];

  const play = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setProgress(1); return; }
    setProgress(0);
    setPlaying(true);
  };
  useEffect(() => { setReady(true); play(); }, []);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const begin = performance.now() - progress * playMs;
    const tick = (now: number) => {
      // rAF timestamps mark the frame start, which can precede the performance.now() read above.
      const next = clamp((now - begin) / playMs, [0, 1]);
      setProgress(next);
      if (next < 1) frame = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const restartFrom = (next: { separation?: number; start?: Fit }) => {
    if (next.separation !== undefined) setSeparation(next.separation);
    if (next.start) setStart(next.start);
    play();
  };
  const moveStart = ([mean, logSd]: [number, number]) => restartFrom({ start: { mean: Math.round(clamp(mean, [-3.5, 3.5]) * 10) / 10, logSd: clamp(logSd, logSdRange) } });
  const target = (x: number) => Math.exp(logTarget(x, separation));
  const regime = separation < peakMinimaAppear
    ? 'one reverse-KL valley, at the centre'
    : separation < peakMinimaWin ? 'one-peak valleys exist, the centre is still cheapest' : 'one-peak valleys are cheapest; the centre survives as a local minimum';

  return (
    <figure className="explorer kl-explorer" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header">
        <span className="explorer-equation">Forward and reverse KL</span>
        <button type="button" disabled={!ready} onClick={() => playing ? setPlaying(false) : play()}>{playing ? 'Pause' : 'Replay descent'}</button>
      </div>
      {directions.map(({ direction, label }) => {
        const fit = at(direction);
        const shown = paths[direction].slice(0, Math.round(progress * (paths[direction].length - 1)) + 1);
        return (
          <section key={direction} className="kl-row" aria-label={label}>
            <p className="kl-readout">
              <span>{label}</span>
              {ready && <span>= <output data-testid={`${direction}-kl`}>{show(divergence(direction, fit, separation))}</output> nats · μ = <output data-testid={`${direction}-mean`}>{show(fit.mean)}</output>, σ = {show(Math.exp(fit.logSd))}</span>}
            </p>
            <div className="kl-views">
              <div className="kl-view" aria-hidden="true">
                <Mafs height={150} pan={false} zoom={false} preserveAspectRatio={false} viewBox={{ x: [-5, 5], y: [-0.06, 0.85], padding: 0 }}>
                  <Polygon points={[[-5, 0], ...samples.map(x => [x, target(x)] as [number, number]), [5, 0]]} color={muted} fillOpacity={0.18} weight={1} />
                  <Plot.OfX y={x => Math.min(gaussian(fit)(x), 0.85)} color={ink} weight={2.5} />
                  <Polyline points={[[-5, 0], [5, 0]]} color={muted} weight={1} />
                </Mafs>
              </div>
              <div className="kl-view kl-landscape">
                <Mafs height={150} pan={false} zoom={false} preserveAspectRatio={false} viewBox={{ x: [...meanRange], y: [...logSdRange], padding: 0 }}
                  onClick={point => moveStart(point as [number, number])}>
                  <Coordinates.Cartesian subdivisions={false} xAxis={{ axis: false, lines: 2, labels: false }} yAxis={{ axis: false, lines: Math.log(2), labels: false }} />
                  {[-4, -2, 0, 2, 4].map(mean => <Text key={mean} x={mean} y={logSdRange[0] + 0.18} attach={mean === -4 ? 'ne' : mean === 4 ? 'nw' : 'n'} attachDistance={3} size={11} color={muted}>{mean === 0 ? 'μ = 0' : mean}</Text>)}
                  {[0.25, 0.5, 1, 2].map(sd => <Text key={sd} x={meanRange[0]} y={Math.log(sd)} attach="e" attachDistance={3} size={11} color={muted}>{`σ ${sd}`}</Text>)}
                  {rings[direction].map((ring, i) => <Polyline key={i} points={ring} color={muted} weight={1} />)}
                  <Polyline points={shown.map(p => [p.mean, p.logSd] as [number, number])} color={ink} weight={2} />
                  <Point x={fit.mean} y={fit.logSd} color={ink} />
                  <MovablePoint point={[start.mean, start.logSd]} onMove={moveStart} color={ink} />
                </Mafs>
              </div>
            </div>
          </section>
        );
      })}
      <div className="explorer-controls">
        <div className="explorer-control">
          <label htmlFor={`${id}-separation`}>Peak separation d <output aria-hidden="true">{separation.toFixed(2)}</output></label>
          <input id={`${id}-separation`} type="range" min="0.5" max="3" step="0.01" value={separation} list={`${id}-thresholds`} disabled={!ready} onChange={event => restartFrom({ separation: event.currentTarget.valueAsNumber })} />
          <datalist id={`${id}-thresholds`}><option value={peakMinimaAppear} /><option value={peakMinimaWin} /></datalist>
        </div>
        <div className="explorer-control">
          <label htmlFor={`${id}-start`}>Starting mean <output aria-hidden="true">{start.mean.toFixed(1)}</output></label>
          <input id={`${id}-start`} type="range" min="-3.5" max="3.5" step="0.1" value={start.mean} disabled={!ready} onChange={event => restartFrom({ start: { ...start, mean: event.currentTarget.valueAsNumber } })} />
        </div>
        <div className="explorer-control kl-scrub">
          <label htmlFor={`${id}-progress`}>Descent progress <output aria-hidden="true">{Math.round(progress * 100)}%</output></label>
          <input id={`${id}-progress`} type="range" min="0" max="1" step="0.001" value={progress} disabled={!ready} onChange={event => { setPlaying(false); setProgress(event.currentTarget.valueAsNumber); }} />
        </div>
      </div>
      <p className="kl-regime" aria-live="polite">d / s = {(separation / peakSd).toFixed(2)}: {regime}.</p>
      <figcaption id={`${id}-caption`}>Left: target p (shaded) and the Gaussian q. Right: each objective's contour lines over q's mean μ and log standard deviation, with the gradient-descent path. Drag the hollow point, or click a landscape, to start elsewhere; scrub the progress slider to step through the descent. Slider ticks mark d = {peakMinimaAppear}, where one-peak reverse-KL valleys appear, and d = {peakMinimaWin}, where they become the global minimum.</figcaption>
    </figure>
  );
}
