import { useTransform, type MotionValue } from 'motion/react';
import * as m from 'motion/react-m';
import { useId, useRef, useState } from 'react';
import { dragHandlers, MotionFeatures, useHydrated, useSpringValue } from './figure';

const reality = [0.6, 0.3, 0.1]; // true frequencies p of cat, dog, fox
const classes = ['Cat', 'Dog', 'Fox'];
const entropy = -reality.reduce((sum, p) => sum + p * Math.log(p), 0);
const format = (value: number) => Number.isFinite(value) ? value.toFixed(3) : '∞';

// Top: the true class frequencies p beside the model's prediction q, whose bars you drag.
const bars = { bottom: 112, height: 96, left: 40, step: 145, width: 34 };
const barY = (p: number) => bars.bottom - p * bars.height;
const columnX = (i: number) => bars.left + i * bars.step;
// Bottom: each class is a column as wide as p(y) and as tall as its surprise −ln q(y),
// so the total shaded area is the cross-entropy H(p, q).
const bill = { left: 40, right: 470, bottom: 292, height: 130, maxNats: 3.2 };
const billX = reality.reduce<number[]>((edges, p) => [...edges, edges.at(-1)! + p * (bill.right - bill.left)], [bill.left]);
const natsY = (nats: number) => bill.bottom - Math.min(nats, bill.maxNats) / bill.maxNats * bill.height;
const surprise = (q: number) => q > 0 ? -Math.log(q) : Infinity;
// Springs can overshoot below zero; the drawing floors q so the logarithm stays finite.
const drawnSurprise = (q: number) => -Math.log(Math.max(q, 1e-6));

function Column({ index, q, target }: { index: number; q: MotionValue<number>; target: number }) {
  const [left, right] = [billX[index], billX[index + 1]];
  const ideal = natsY(surprise(reality[index]));
  const top = useTransform(q, v => natsY(drawnSurprise(v)));
  const barTop = useTransform(q, barY);
  const barHeight = useTransform(q, v => v * bars.height);
  // Gap to the floor: extra loss where q underrates the class, a saving where it overrates it.
  const gapY = useTransform(top, t => Math.min(t, ideal));
  const gapHeight = useTransform(top, t => Math.abs(t - ideal));
  const paidHeight = useTransform(top, t => bill.bottom - t);
  return <>
    <m.rect className="loss-q-bar" x={columnX(index) + bars.width + 4} y={barTop} width={bars.width} height={barHeight} />
    <m.rect className="bill-paid" x={left + 1} y={top} width={right - left - 2} height={paidHeight} />
    <m.rect className={target < reality[index] ? 'bill-waste' : 'bill-saving'} x={left + 1} y={gapY} width={right - left - 2} height={gapHeight} />
    <line className="bill-ideal" x1={left + 1} x2={right - 1} y1={ideal} y2={ideal} />
  </>;
}

export default function LossExplorer() {
  const id = useId();
  const ready = useHydrated();
  const dragging = useRef(0);
  const [cat, setCat] = useState(30);
  const [dog, setDog] = useState(30);

  const assumed = [cat / 100, dog / 100, (100 - cat - dog) / 100];
  const crossEntropy = -reality.reduce((sum, p, i) => sum + p * Math.log(assumed[i]), 0);
  const excess = Math.max(0, crossEntropy - entropy);
  const springs = [useSpringValue(assumed[0]), useSpringValue(assumed[1]), useSpringValue(assumed[2])];

  const setCatKeepingOrder = (value: number) => { setCat(value); setDog(current => Math.min(current, 100 - value)); };
  // Dragging fox trades against dog, so cat stays where the reader left it.
  const setFromBar = (index: number, percent: number) => {
    if (index === 0) setCatKeepingOrder(Math.min(100, percent));
    else if (index === 1) setDog(Math.min(percent, 100 - cat));
    else setDog(100 - cat - Math.min(percent, 100 - cat));
  };
  // The bar under the press is the one the drag adjusts.
  const drag = dragHandlers((point, pressed) => {
    if (pressed) dragging.current = Math.max(0, Math.min(2, Math.floor((point.x - bars.left + 20) / bars.step)));
    setFromBar(dragging.current, Math.round(Math.max(0, Math.min(1, (bars.bottom - point.y) / bars.height)) * 100));
  }, point => point.y <= bars.bottom + 24);

  return (
    <figure className="explorer loss-explorer" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header">
        <span className="explorer-equation">Cross-entropy as an area</span>
      </div>
      <svg viewBox="0 0 480 312" role="img" aria-label="True class frequencies versus the predicted probabilities, and the cross-entropy they produce" {...drag}>
        <desc>{classes.map((name, i) => `${name}: true ${reality[i] * 100}%, predicted ${Math.round(assumed[i] * 100)}%, surprise ${format(surprise(assumed[i]))} nats`).join('. ')}</desc>
        <line className="plot-axis" x1={bars.left - 10} x2={bill.right} y1={bars.bottom} y2={bars.bottom} />
        {classes.map((name, i) => (
          <g key={name}>
            <rect className="loss-p-bar" x={columnX(i)} y={barY(reality[i])} width={bars.width} height={reality[i] * bars.height} />
            <text className="loss-plot-label" x={columnX(i) + bars.width + 2} y={bars.bottom + 18} textAnchor="middle">{name}</text>
            <text className="loss-plot-note" x={columnX(i) + bars.width * 1.5 + 4} y={barY(assumed[i]) - 6} textAnchor="middle">{Math.round(assumed[i] * 100)}%</text>
          </g>
        ))}
        <text className="loss-plot-note" x={bill.left} y={natsY(bill.maxNats) - 8}>Surprise −ln q × how often the class occurs: the shaded area is the loss</text>
        <line className="plot-axis" x1={bill.left} x2={bill.right} y1={bill.bottom} y2={bill.bottom} />
        {[1, 2, 3].map(nats => <text key={nats} className="loss-plot-note" x={bill.left - 6} y={natsY(nats) + 4} textAnchor="end">{nats}</text>)}
        {classes.map((name, i) => <text key={name} className="loss-plot-note" x={(billX[i] + billX[i + 1]) / 2} y={bill.bottom + 16} textAnchor="middle">{name.toLowerCase()}</text>)}
        {ready && <MotionFeatures>{springs.map((q, i) => <Column key={i} index={i} q={q} target={assumed[i]} />)}</MotionFeatures>}
      </svg>
      <div className="explorer-controls">
        <div className="explorer-control">
          <label htmlFor={`${id}-cat`}>Predicted cat <output aria-hidden="true">{cat}%</output></label>
          <input id={`${id}-cat`} type="range" min="0" max="100" value={cat} disabled={!ready} onChange={event => setCatKeepingOrder(event.currentTarget.valueAsNumber)} />
        </div>
        <div className="explorer-control">
          <label htmlFor={`${id}-dog`}>Predicted dog <output aria-hidden="true">{dog}%</output></label>
          <input id={`${id}-dog`} type="range" min="0" max={100 - cat} value={dog} disabled={!ready || cat === 100} onChange={event => setDog(event.currentTarget.valueAsNumber)} />
        </div>
      </div>
      <div className="loss-actions">
        <button type="button" disabled={!ready} onClick={() => { setCat(60); setDog(30); }}>Predict the true frequencies</button>
        <button type="button" disabled={!ready} onClick={() => { setCat(30); setDog(30); }}>Reset</button>
      </div>
      <dl className="loss-costs" aria-live="polite" aria-atomic="true">
        <div><dt>Floor: entropy H(p)</dt><dd>{format(entropy)} <span>nats</span></dd></div>
        <div><dt>Loss: cross-entropy H(p, q)</dt><dd><output data-testid="cross-entropy">{format(crossEntropy)}</output> <span>nats</span></dd></div>
        <div><dt>Gap: KL(p ‖ q)</dt><dd><output data-testid="kl-gap">{format(excess)}</output> <span>nats</span></dd></div>
      </dl>
      {!Number.isFinite(crossEntropy) && <p className="loss-infinite">A class that occurs got probability zero. The loss is infinite.</p>}
      <figcaption id={`${id}-caption`}>Drag the dark bars, or use the sliders; fox gets the remaining {100 - cat - dog}%. Each dashed line is the class's surprise when q = p, so the columns under the dashes add up to the floor H(p). Dark shading is extra loss, light shading a saving, and the extra loss always wins, by exactly KL(p ‖ q).</figcaption>
      <noscript>Enable JavaScript to adjust the predicted probabilities.</noscript>
    </figure>
  );
}
