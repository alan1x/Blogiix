import { useEffect, useId, useState } from 'react';
import '../../styles/loss-explorer.css';

const reality = [0.6, 0.3, 0.1];
const weather = ['Sunny', 'Rain', 'Storm'];
const entropy = -reality.reduce((sum, p) => sum + p * Math.log2(p), 0);
const format = (value: number) => Number.isFinite(value) ? value.toFixed(3) : '∞';

export default function LossExplorer() {
  const id = useId();
  const [ready, setReady] = useState(false);
  const [sunny, setSunny] = useState(30);
  const [rain, setRain] = useState(30);
  useEffect(() => setReady(true), []);

  const assumed = [sunny / 100, rain / 100, (100 - sunny - rain) / 100];
  const crossEntropy = -reality.reduce((sum, p, i) => sum + p * Math.log2(assumed[i]), 0);
  const excess = Math.max(0, crossEntropy - entropy);

  return (
    <figure className="explorer loss-explorer" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header">
        <span className="explorer-equation">The price of a wrong assumption</span>
      </div>
      <svg viewBox="0 0 480 220" role="img" aria-label="Reality versus your assumed weather probabilities">
        <desc>{weather.map((name, i) => `${name}: reality ${reality[i] * 100}%, assumed ${Math.round(assumed[i] * 100)}%`).join('. ')}</desc>
        <line className="plot-axis" x1="25" x2="460" y1="180" y2="180" />
        {weather.map((name, i) => (
          <g key={name}>
            <rect x={55 + i * 145} y={180 - reality[i] * 140} width="38" height={reality[i] * 140} fill="var(--muted)" />
            <rect x={98 + i * 145} y={180 - assumed[i] * 140} width="38" height={assumed[i] * 140} fill="var(--accent)" />
            <text className="loss-plot-label" x={74 + i * 145} y={170 - reality[i] * 140} textAnchor="middle">{reality[i] * 100}%</text>
            <text className="loss-plot-label" x={117 + i * 145} y={170 - assumed[i] * 140} textAnchor="middle">{Math.round(assumed[i] * 100)}%</text>
            <text className="loss-plot-label" x={95 + i * 145} y="208" textAnchor="middle">{name}</text>
          </g>
        ))}
      </svg>
      <p className="loss-legend"><span>Left bars: reality p</span><span>Right bars: your code q</span></p>
      <div className="explorer-controls">
        <div className="explorer-control">
          <label htmlFor={`${id}-sunny`}>Assumed sunshine <output aria-hidden="true">{sunny}%</output></label>
          <input id={`${id}-sunny`} type="range" min="0" max="100" value={sunny} disabled={!ready} onChange={event => {
            const value = event.currentTarget.valueAsNumber;
            setSunny(value);
            setRain(Math.min(rain, 100 - value));
          }} />
        </div>
        <div className="explorer-control">
          <label htmlFor={`${id}-rain`}>Assumed rain <output aria-hidden="true">{rain}%</output></label>
          <input id={`${id}-rain`} type="range" min="0" max={100 - sunny} value={rain} disabled={!ready || sunny === 100} onChange={event => setRain(event.currentTarget.valueAsNumber)} />
        </div>
      </div>
      <p className="loss-remaining">Storm gets the remaining {100 - sunny - rain}%.</p>
      <div className="loss-actions">
        <button type="button" disabled={!ready} onClick={() => { setSunny(60); setRain(30); }}>Match reality</button>
        <button type="button" disabled={!ready} onClick={() => { setSunny(30); setRain(30); }}>Reset assumptions</button>
      </div>
      <dl className="loss-costs" aria-live="polite" aria-atomic="true">
        <div><dt>Entropy H(p)</dt><dd>{format(entropy)} <span>bits</span></dd></div>
        <div><dt>Cross-entropy H(p, q)</dt><dd><output data-testid="cross-entropy">{format(crossEntropy)}</output> <span>bits</span></dd></div>
        <div><dt>Excess bits: KL(p ‖ q)</dt><dd><output data-testid="excess-bits">{format(excess)}</output> <span>bits</span></dd></div>
      </dl>
      {Number.isFinite(crossEntropy) ? (
        <div className="loss-cost-bar" role="img" aria-label={`Average code length: ${format(entropy)} unavoidable bits plus ${format(excess)} excess bits.`}>
          <span style={{ width: `${entropy / crossEntropy * 100}%` }} />
        </div>
      ) : <p>A possible event has no code. Average length is infinite.</p>}
      <figcaption id={`${id}-caption`}>Adjust your assumptions; reality stays fixed. The shaded part of the cost bar is excess bits. Match reality to remove it, or assign zero to an event to see the cost diverge. Sliders also work with arrow keys.</figcaption>
      <noscript>Enable JavaScript to adjust the weather probabilities.</noscript>
    </figure>
  );
}
