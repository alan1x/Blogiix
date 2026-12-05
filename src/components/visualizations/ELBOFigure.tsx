import { useId, useRef, useState } from 'react';
import { useHydrated, useSvgDrag } from './figure';

// Fixed posterior N(0, 1): the Gaussian KL is exact, not a sampled estimate.
const posteriorKL = (mean: number, spread: number) => Math.max(0, (mean ** 2 + spread ** 2 - 1 - 2 * Math.log(spread)) / 2);
const evidence = -1;
const initialApproximation = { mean: -1.5, spread: 0.65 };
const densityPath = (range: number, steps: number) => Array.from({ length: steps + 1 }, (_, i) => {
  const z = -range + i * (2 * range / steps);
  const density = Math.exp(-0.5 * z ** 2) / Math.sqrt(2 * Math.PI);
  return `${i ? 'L' : 'M'}${(240 + z * 54).toFixed(2)} ${(220 - density * 170).toFixed(2)}`;
}).join(' ');

const trueDensity = densityPath(4, 120);
const approximationDensity = densityPath(8, 120);

export default function ELBOFigure() {
  const id = useId();
  const ready = useHydrated();
  const [approximation, setApproximation] = useState(initialApproximation);
  const { mean, spread } = approximation;
  const draggedApproximation = useRef(approximation);
  const svgRef = useRef<SVGSVGElement>(null);
  const curveRef = useRef<SVGPathElement>(null);
  const handleRef = useRef<SVGGElement>(null);
  const gapRef = useRef<SVGRectElement>(null);
  const gapLabelRef = useRef<SVGTextElement>(null);
  const boundRef = useRef<SVGLineElement>(null);
  const boundPointRef = useRef<SVGCircleElement>(null);
  const boundLabelRef = useRef<SVGTextElement>(null);
  const elboValueRef = useRef<HTMLOutputElement>(null);
  const klValueRef = useRef<HTMLOutputElement>(null);
  const gap = posteriorKL(mean, spread);
  const gapHeight = 48 * gap;
  const boundY = 280 + gapHeight;
  const handleX = 240 + mean * 54;
  const handleY = 220 - 170 / (spread * Math.sqrt(2 * Math.PI));
  const drawApproximation = (next: typeof initialApproximation) => {
    const nextGap = posteriorKL(next.mean, next.spread);
    const nextGapHeight = 48 * nextGap;
    const nextBoundY = 280 + nextGapHeight;
    const nextTransform = `matrix(${next.spread} 0 0 ${1 / next.spread} ${240 * (1 - next.spread) + next.mean * 54} ${220 * (1 - 1 / next.spread)})`;
    curveRef.current?.setAttribute('transform', nextTransform);
    handleRef.current?.setAttribute('transform', `translate(${240 + next.mean * 54} ${220 - 170 / (next.spread * Math.sqrt(2 * Math.PI))})`);
    gapRef.current?.setAttribute('height', String(nextGapHeight));
    gapLabelRef.current?.setAttribute('y', String(280 + nextGapHeight / 2 + 5));
    gapLabelRef.current?.setAttribute('opacity', String(Math.min(1, nextGapHeight / 15)));
    boundRef.current?.setAttribute('y1', String(nextBoundY));
    boundRef.current?.setAttribute('y2', String(nextBoundY));
    boundPointRef.current?.setAttribute('cy', String(nextBoundY));
    boundLabelRef.current?.setAttribute('y', String(nextBoundY + 20));
    elboValueRef.current?.replaceChildren((evidence - nextGap).toFixed(3));
    klValueRef.current?.replaceChildren(nextGap.toFixed(3));
    svgRef.current?.setAttribute('aria-label', `Posterior KL is ${nextGap.toFixed(3)} nats. ELBO is ${(evidence - nextGap).toFixed(3)}; log evidence stays at -1.`);
  };
  const updateApproximation = (nextMean: number, nextSpread: number) => {
    const next = {
      mean: Number.isFinite(nextMean) ? Math.round(Math.min(2, Math.max(-2, nextMean)) * 100) / 100 : mean,
      spread: Number.isFinite(nextSpread) ? Math.round(Math.min(1.5, Math.max(0.5, nextSpread)) * 100) / 100 : spread,
    };
    draggedApproximation.current = next;
    setApproximation(next);
  };
  const drag = useSvgDrag(point => {
    const current = draggedApproximation.current;
    const next = {
      mean: Math.round(Math.min(2, Math.max(-2, (point.x - 240) / 54)) * 100) / 100,
      spread: Math.round(Math.min(1.5, Math.max(0.5, 170 / (Math.max(1, 220 - point.y) * Math.sqrt(2 * Math.PI)))) * 100) / 100,
    };
    if (next.mean === current.mean && next.spread === current.spread) return;
    draggedApproximation.current = next;
    drawApproximation(next);
  }, point => point.y > 65 && point.y < 220);
  const curveTransform = `matrix(${spread} 0 0 ${1 / spread} ${240 * (1 - spread) + mean * 54} ${220 * (1 - 1 / spread)})`;

  return (
    <figure className="explorer elbo-explorer" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header"><span className="explorer-equation">Closing the gap</span></div>
      <div className="explorer-plot">
        <svg {...drag} ref={svgRef} onLostPointerCapture={event => { drag.onLostPointerCapture(event); setApproximation(draggedApproximation.current); }} viewBox="0 0 480 414" role="group" aria-label={`Posterior KL is ${gap.toFixed(3)} nats. ELBO is ${(evidence - gap).toFixed(3)}; log evidence stays at -1.`}>
          <line className="concept-curve" x1="24" x2="50" y1="22" y2="22" />
          <text className="concept-label" x="60" y="27">true posterior p(z | x)</text>
          <line className="concept-curve concept-curve-alt" x1="24" x2="50" y1="46" y2="46" />
          <text className="concept-label concept-label-muted" x="60" y="51">approximation q(z | x)</text>
          <line className="plot-axis" x1="24" x2="456" y1="220" y2="220" />
          {[-4, 0, 4].map(z => <text key={z} className="concept-tick" x={240 + z * 54} y="239" textAnchor="middle">{z}</text>)}
          <text className="concept-tick" x="456" y="258" textAnchor="end">hidden value z</text>
          {ready && <>
            <defs><clipPath id={`${id}-density-clip`}><rect x="24" y="60" width="432" height="160" /></clipPath></defs>
            <g clipPath={`url(#${id}-density-clip)`}>
              <path className="elbo-density" d={`${trueDensity} L456 220 L24 220 Z`} />
              <path className="concept-curve" d={trueDensity} />
              <path className="concept-curve concept-curve-alt" d={approximationDensity} transform={curveTransform} />
            </g>
            <g ref={handleRef} transform={`translate(${handleX} ${handleY})`} className="posterior-handle profile-node" role="button" tabIndex={0} aria-label="Reshape posterior" aria-description="Left and right move the mean. Up and down change the spread. Enter matches the true posterior." onKeyDown={event => {
              if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '].includes(event.key)) return;
              event.preventDefault();
              if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') updateApproximation(mean + (event.key === 'ArrowRight' ? 0.1 : -0.1), spread);
              else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') updateApproximation(mean, spread + (event.key === 'ArrowDown' ? 0.05 : -0.05));
              else updateApproximation(0, 1);
            }}>
              <circle r="20" fill="transparent" />
              <circle className="profile-handle" r="7" />
            </g>
            <rect ref={gapRef} className="elbo-gap" x="24" y="280" width="432" height={gapHeight} />
            <text ref={gapLabelRef} className="concept-label" x="240" y={280 + gapHeight / 2 + 5} opacity={Math.min(1, gapHeight / 15)} textAnchor="middle">posterior KL</text>
            <line ref={boundRef} className="concept-curve" x1="24" x2="456" y1={boundY} y2={boundY} />
            <circle ref={boundPointRef} className="concept-point" cx="456" cy={boundY} r="4" />
            <text ref={boundLabelRef} className="concept-label" x="24" y={boundY + 20}>ELBO</text>
          </>}
          <line className="concept-gap" x1="24" x2="456" y1="280" y2="280" />
          <text className="concept-label" x="24" y="271">log evidence · fixed at −1</text>
        </svg>
      </div>
      <div className="explorer-side">
        <div className="elbo-actions">
          <button type="button" disabled={!ready} onClick={() => updateApproximation(mean / 2, (spread + 1) / 2)}>Improve approximation</button>
          <button type="button" disabled={!ready} onClick={() => updateApproximation(0, 1)}>Match posterior</button>
          <button className="elbo-reset" type="button" disabled={!ready} onClick={() => setApproximation(initialApproximation)}>Reset</button>
        </div>
        {/* Commit edits on blur or Enter so minus signs and decimals can be typed naturally. */}
        <details className="exact-values"><summary>Set exact values</summary>
          <div className="explorer-controls">
            <div className="explorer-control">
              <label htmlFor={`${id}-mean`}>Approximate mean <output aria-hidden="true">{mean.toFixed(2)}</output></label>
              <input id={`${id}-mean`} type="number" min="-2" max="2" step="0.01" key={mean} defaultValue={mean} disabled={!ready} onBlur={event => { updateApproximation(event.currentTarget.valueAsNumber, spread); }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
            </div>
            <div className="explorer-control">
              <label htmlFor={`${id}-spread`}>Approximate spread <output aria-hidden="true">{spread.toFixed(2)}</output></label>
              <input id={`${id}-spread`} type="number" min="0.5" max="1.5" step="0.01" key={spread} defaultValue={spread} disabled={!ready} onBlur={event => { updateApproximation(mean, event.currentTarget.valueAsNumber); }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
            </div>
          </div>
        </details>
        <dl className="explorer-values" aria-live="polite" aria-atomic="true">
          <div><dt>Log evidence</dt><dd><output data-testid="log-evidence">{evidence.toFixed(3)}</output></dd></div>
          <div><dt>ELBO</dt><dd><output ref={elboValueRef} data-testid="elbo-value">{(evidence - gap).toFixed(3)}</output></dd></div>
          <div><dt>Posterior KL</dt><dd><output ref={klValueRef} data-testid="posterior-kl">{gap.toFixed(3)}</output></dd></div>
        </dl>
      </div>
      <figcaption id={`${id}-caption`}>Drag the hollow peak or use its arrow keys. Matching the solid posterior closes the KL gap while log evidence stays fixed.</figcaption>
      <noscript>Enable JavaScript to adjust the posterior approximation.</noscript>
    </figure>
  );
}
