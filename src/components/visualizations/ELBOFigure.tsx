import { useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import { useId, useState } from 'react';
import { dragHandlers, MotionFeatures, useHydrated, useSpringValue } from './figure';

// Fixed posterior N(0, 1): the Gaussian KL is exact, not a sampled estimate.
const posteriorKL = (mean: number, spread: number) => Math.max(0, (mean ** 2 + spread ** 2 - 1 - 2 * Math.log(spread)) / 2);
const evidence = -1;
const densityPath = (mean: number, spread: number) => Array.from({ length: 121 }, (_, i) => {
  const z = -4 + i / 15;
  const density = Math.exp(-0.5 * ((z - mean) / spread) ** 2) / (spread * Math.sqrt(2 * Math.PI));
  return `${i ? 'L' : 'M'}${(24 + i * 3.6).toFixed(2)} ${(220 - density * 170).toFixed(2)}`;
}).join(' ');

export default function ELBOFigure() {
  const id = useId();
  const ready = useHydrated();
  const [mean, setMean] = useState(-1.5);
  const [spread, setSpread] = useState(0.65);
  const animatedMean = useSpringValue(mean);
  const animatedSpread = useSpringValue(spread);
  const approximation = useTransform([animatedMean, animatedSpread], ([mu, sd]: number[]) => densityPath(mu, sd));
  const boundY = useTransform([animatedMean, animatedSpread], ([mu, sd]: number[]) => 280 + 48 * posteriorKL(mu, sd));
  const gapHeight = useTransform(boundY, y => y - 280);
  const gapLabelY = useTransform(boundY, y => (y + 280) / 2 + 5);
  const gapOpacity = useTransform(gapHeight, height => Math.min(1, height / 15));
  const boundLabelY = useTransform(boundY, y => y + 20);
  const gap = posteriorKL(mean, spread);
  const handleX = useTransform(animatedMean, value => 240 + value * 54);
  const handleY = useTransform(animatedSpread, value => 220 - 170 / (value * Math.sqrt(2 * Math.PI)));
  const changeMean = (value: number) => {
    const next = Number.isFinite(value) ? Math.round(Math.min(2, Math.max(-2, value)) * 100) / 100 : mean;
    setMean(next);
    return next;
  };
  const changeSpread = (value: number) => {
    const next = Number.isFinite(value) ? Math.round(Math.min(1.5, Math.max(0.5, value)) * 100) / 100 : spread;
    setSpread(next);
    return next;
  };
  const drag = dragHandlers(point => {
    changeMean((point.x - 240) / 54);
    changeSpread(170 / (Math.max(1, 220 - point.y) * Math.sqrt(2 * Math.PI)));
  }, point => point.y > 65 && point.y < 220);

  return (
    <figure className="explorer elbo-explorer" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header"><span className="explorer-equation">Closing the gap</span></div>
      <MotionFeatures>
        <svg {...drag} viewBox="0 0 480 414" role="group" aria-label={`Posterior KL is ${gap.toFixed(3)} nats. ELBO is ${(evidence - gap).toFixed(3)}; log evidence stays at -1.`}>
          <line className="concept-curve" x1="24" x2="50" y1="22" y2="22" />
          <text className="concept-label" x="60" y="27">true posterior p(z | x)</text>
          <line className="concept-curve concept-curve-alt" x1="24" x2="50" y1="46" y2="46" />
          <text className="concept-label concept-label-muted" x="60" y="51">approximation q(z | x)</text>
          <line className="plot-axis" x1="24" x2="456" y1="220" y2="220" />
          {[-4, 0, 4].map(z => <text key={z} className="concept-tick" x={240 + z * 54} y="239" textAnchor="middle">{z}</text>)}
          <text className="concept-tick" x="456" y="258" textAnchor="end">hidden value z</text>
          {ready && <>
            <path className="elbo-density" d={`${densityPath(0, 1)} L456 220 L24 220 Z`} />
            <path className="concept-curve" d={densityPath(0, 1)} />
            <m.path className="concept-curve concept-curve-alt" d={approximation} />
            <m.g className="posterior-handle profile-node" role="button" tabIndex={0} aria-label="Reshape posterior" aria-description="Left and right move the mean. Up and down change the spread. Enter matches the true posterior." onKeyDown={event => {
              if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '].includes(event.key)) return;
              event.preventDefault();
              if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') changeMean(mean + (event.key === 'ArrowRight' ? 0.1 : -0.1));
              else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') changeSpread(spread + (event.key === 'ArrowDown' ? 0.05 : -0.05));
              else { setMean(0); setSpread(1); }
            }}>
              <m.circle cx={handleX} cy={handleY} r="20" fill="transparent" />
              <m.circle className="profile-handle" cx={handleX} cy={handleY} r="7" />
            </m.g>
            <m.rect className="elbo-gap" x="24" y="280" width="432" height={gapHeight} />
            <m.text className="concept-label" x="240" y={gapLabelY} opacity={gapOpacity} textAnchor="middle">posterior KL</m.text>
            <m.line className="concept-curve" x1="24" x2="456" y1={boundY} y2={boundY} />
            <m.circle className="concept-point" cx="456" cy={boundY} r="4" />
            <m.text className="concept-label" x="24" y={boundLabelY}>ELBO</m.text>
          </>}
          <line className="concept-gap" x1="24" x2="456" y1="280" y2="280" />
          <text className="concept-label" x="24" y="271">log evidence · fixed at −1</text>
        </svg>
      </MotionFeatures>
      {/* Commit edits on blur or Enter so minus signs and decimals can be typed naturally. */}
      <details className="exact-values"><summary>Set exact values</summary>
      <div className="explorer-controls">
        <div className="explorer-control">
          <label htmlFor={`${id}-mean`}>Approximate mean <output aria-hidden="true">{mean.toFixed(2)}</output></label>
          <input id={`${id}-mean`} type="number" min="-2" max="2" step="0.01" key={mean} defaultValue={mean} disabled={!ready} onBlur={event => { event.currentTarget.value = String(changeMean(event.currentTarget.valueAsNumber)); }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
        </div>
        <div className="explorer-control">
          <label htmlFor={`${id}-spread`}>Approximate spread <output aria-hidden="true">{spread.toFixed(2)}</output></label>
          <input id={`${id}-spread`} type="number" min="0.5" max="1.5" step="0.01" key={spread} defaultValue={spread} disabled={!ready} onBlur={event => { event.currentTarget.value = String(changeSpread(event.currentTarget.valueAsNumber)); }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
        </div>
      </div>
      </details>
      <div className="elbo-actions">
        <button type="button" disabled={!ready} onClick={() => { setMean(Math.round(mean * 50) / 100); setSpread(Math.round((spread + 1) * 50) / 100); }}>Improve approximation</button>
        <button type="button" disabled={!ready} onClick={() => { setMean(0); setSpread(1); }}>Match posterior</button>
      </div>
      <dl className="equivalence-values" aria-live="polite" aria-atomic="true">
        <div><dt>Log evidence</dt><dd><output data-testid="log-evidence">{evidence.toFixed(3)}</output></dd></div>
        <div><dt>ELBO</dt><dd><output data-testid="elbo-value">{(evidence - gap).toFixed(3)}</output></dd></div>
        <div><dt>Posterior KL</dt><dd><output data-testid="posterior-kl">{gap.toFixed(3)}</output></dd></div>
      </dl>
      <figcaption id={`${id}-caption`}>Drag the hollow peak: sideways moves the approximation; upward narrows it. Fit it to the solid posterior and watch the KL gap close. Arrow keys also move the handle. The model stays fixed; this Gaussian example has an exact gap, measured in nats.</figcaption>
      <noscript>Enable JavaScript to adjust the posterior approximation.</noscript>
    </figure>
  );
}
