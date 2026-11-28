import { useTransform, type MotionValue } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { MotionFeatures } from './MotionFeatures';
import { useSpringValue } from './useSpringValue';
import '../../styles/loss-explorer.css';

const reality = [0.6, 0.3, 0.1];
const weather = ['Sunny', 'Rain', 'Storm'];
const entropy = -reality.reduce((sum, p) => sum + p * Math.log2(p), 0);
const format = (value: number) => Number.isFinite(value) ? value.toFixed(3) : '∞';

// Top: reality p beside your code's probabilities q, whose bars you drag.
const bars = { bottom: 112, height: 96, left: 40, step: 145, width: 34 };
const barY = (p: number) => bars.bottom - p * bars.height;
const columnX = (i: number) => bars.left + i * bars.step;
// Bottom: the average bill. Each event is a column as wide as p(x) and as tall as its code
// length −log₂ q(x), so the total shaded area is the cross-entropy H(p, q).
const bill = { left: 40, right: 470, bottom: 292, height: 130, maxBits: 4.5 };
const billX = reality.reduce<number[]>((edges, p) => [...edges, edges.at(-1)! + p * (bill.right - bill.left)], [bill.left]);
const bitsY = (bits: number) => bill.bottom - Math.min(bits, bill.maxBits) / bill.maxBits * bill.height;
const codeLength = (q: number) => q > 0 ? -Math.log2(q) : Infinity;
// Springs can overshoot below zero; the drawing floors q so the logarithm stays finite.
const drawnLength = (q: number) => -Math.log2(Math.max(q, 1e-6));

function Column({ index, q, target }: { index: number; q: MotionValue<number>; target: number }) {
  const [left, right] = [billX[index], billX[index + 1]];
  const ideal = bitsY(codeLength(reality[index]));
  const top = useTransform(q, v => bitsY(drawnLength(v)));
  const barTop = useTransform(q, barY);
  const barHeight = useTransform(q, v => v * bars.height);
  // Signed gap to the ideal: waste where q underrates the event, savings where it overrates it.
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
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef<number | null>(null);
  const [ready, setReady] = useState(false);
  const [sunny, setSunny] = useState(30);
  const [rain, setRain] = useState(30);
  useEffect(() => setReady(true), []);

  const assumed = [sunny / 100, rain / 100, (100 - sunny - rain) / 100];
  const crossEntropy = -reality.reduce((sum, p, i) => sum + p * Math.log2(assumed[i]), 0);
  const excess = Math.max(0, crossEntropy - entropy);
  const springs = [useSpringValue(assumed[0]), useSpringValue(assumed[1]), useSpringValue(assumed[2])];

  const setSunnyKeepingOrder = (value: number) => { setSunny(value); setRain(current => Math.min(current, 100 - value)); };
  // Dragging storm trades against rain, so sunshine stays where the reader left it.
  const setFromBar = (index: number, percent: number) => {
    if (index === 0) setSunnyKeepingOrder(Math.min(100, percent));
    else if (index === 1) setRain(Math.min(percent, 100 - sunny));
    else setRain(100 - sunny - Math.min(percent, 100 - sunny));
  };
  const drag = (event: PointerEvent<SVGSVGElement>) => {
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    if (event.type === 'pointerdown') {
      if (point.y > bars.bottom + 24) return;
      dragging.current = Math.max(0, Math.min(2, Math.floor((point.x - bars.left + 20) / bars.step)));
      event.currentTarget.setPointerCapture(event.pointerId);
    } else if (!event.currentTarget.hasPointerCapture(event.pointerId) || dragging.current === null) return;
    setFromBar(dragging.current, Math.round(Math.max(0, Math.min(1, (bars.bottom - point.y) / bars.height)) * 100));
  };

  return (
    <figure className="explorer loss-explorer" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header">
        <span className="explorer-equation">The price of a wrong assumption</span>
      </div>
      <svg ref={svg} viewBox="0 0 480 312" role="img" aria-label="Reality versus your assumed weather probabilities, and the average code length they produce" onPointerDown={drag} onPointerMove={drag}>
        <desc>{weather.map((name, i) => `${name}: reality ${reality[i] * 100}%, assumed ${Math.round(assumed[i] * 100)}%, code length ${format(codeLength(assumed[i]))} bits`).join('. ')}</desc>
        <line className="plot-axis" x1={bars.left - 10} x2={bill.right} y1={bars.bottom} y2={bars.bottom} />
        {weather.map((name, i) => (
          <g key={name}>
            <rect className="loss-p-bar" x={columnX(i)} y={barY(reality[i])} width={bars.width} height={reality[i] * bars.height} />
            <text className="loss-plot-label" x={columnX(i) + bars.width + 2} y={bars.bottom + 18} textAnchor="middle">{name}</text>
            <text className="loss-plot-note" x={columnX(i) + bars.width * 1.5 + 4} y={barY(assumed[i]) - 6} textAnchor="middle">{Math.round(assumed[i] * 100)}%</text>
          </g>
        ))}
        <text className="loss-plot-note" x={bill.left} y={bitsY(bill.maxBits) - 8}>Bits per report × how often it happens: the shaded area is the average bill</text>
        <line className="plot-axis" x1={bill.left} x2={bill.right} y1={bill.bottom} y2={bill.bottom} />
        {[1, 2, 3, 4].map(bits => <text key={bits} className="loss-plot-note" x={bill.left - 6} y={bitsY(bits) + 4} textAnchor="end">{bits}</text>)}
        {weather.map((name, i) => <text key={name} className="loss-plot-note" x={(billX[i] + billX[i + 1]) / 2} y={bill.bottom + 16} textAnchor="middle">{name.toLowerCase()}</text>)}
        {ready && <MotionFeatures>{springs.map((q, i) => <Column key={i} index={i} q={q} target={assumed[i]} />)}</MotionFeatures>}
      </svg>
      <div className="explorer-controls">
        <div className="explorer-control">
          <label htmlFor={`${id}-sunny`}>Assumed sunshine <output aria-hidden="true">{sunny}%</output></label>
          <input id={`${id}-sunny`} type="range" min="0" max="100" value={sunny} disabled={!ready} onChange={event => setSunnyKeepingOrder(event.currentTarget.valueAsNumber)} />
        </div>
        <div className="explorer-control">
          <label htmlFor={`${id}-rain`}>Assumed rain <output aria-hidden="true">{rain}%</output></label>
          <input id={`${id}-rain`} type="range" min="0" max={100 - sunny} value={rain} disabled={!ready || sunny === 100} onChange={event => setRain(event.currentTarget.valueAsNumber)} />
        </div>
      </div>
      <div className="loss-actions">
        <button type="button" disabled={!ready} onClick={() => { setSunny(60); setRain(30); }}>Match reality</button>
        <button type="button" disabled={!ready} onClick={() => { setSunny(30); setRain(30); }}>Reset assumptions</button>
      </div>
      <dl className="loss-costs" aria-live="polite" aria-atomic="true">
        <div><dt>Entropy H(p)</dt><dd>{format(entropy)} <span>bits</span></dd></div>
        <div><dt>Cross-entropy H(p, q)</dt><dd><output data-testid="cross-entropy">{format(crossEntropy)}</output> <span>bits</span></dd></div>
        <div><dt>Excess bits: KL(p ‖ q)</dt><dd><output data-testid="excess-bits">{format(excess)}</output> <span>bits</span></dd></div>
      </dl>
      {!Number.isFinite(crossEntropy) && <p className="loss-infinite">A possible event has no code. Average length is infinite.</p>}
      <figcaption id={`${id}-caption`}>Drag the dark bars, or use the sliders; storm takes the remaining {100 - sunny - rain}%. The bottom chart is the bill: the area of the grey columns is the average code length. The line in each column is the ideal length; the strong shading is waste, the light shading is savings, and waste always wins on average, by exactly KL(p ‖ q).</figcaption>
      <noscript>Enable JavaScript to adjust the weather probabilities.</noscript>
    </figure>
  );
}
