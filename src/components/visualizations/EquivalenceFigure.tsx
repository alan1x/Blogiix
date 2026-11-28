import { useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import { useId, useState } from 'react';
import { dragHandlers, MotionFeatures, useHydrated, useSpringValue } from './figure';

// A binary classifier on inputs that are positive 70% of the time, p = 0.7. Cross-entropy and forward KL differ by the constant H(p),
// so at every q their slopes, the gradients, are identical.
const p = 0.7;
const entropy = -p * Math.log(p) - (1 - p) * Math.log(1 - p);
const crossEntropy = (q: number) => -p * Math.log(q) - (1 - p) * Math.log(1 - q);
const slope = (q: number) => -p / q + (1 - p) / (1 - q);

const plot = { left: 36, right: 470, top: 12, bottom: 250, qMin: 0.03, qMax: 0.97, yMax: 3 };
const toX = (q: number) => plot.left + (q - plot.qMin) / (plot.qMax - plot.qMin) * (plot.right - plot.left);
const toY = (y: number) => plot.bottom - Math.min(y, plot.yMax) / plot.yMax * (plot.bottom - plot.top);
const fromX = (x: number) => plot.qMin + (x - plot.left) / (plot.right - plot.left) * (plot.qMax - plot.qMin);
const curve = (shift: number) => Array.from({ length: 121 }, (_, i) => {
  const q = plot.qMin + i / 120 * (plot.qMax - plot.qMin);
  return `${i ? 'L' : 'M'}${toX(q).toFixed(1)} ${toY(crossEntropy(q) - shift).toFixed(1)}`;
}).join('');
// A short tangent segment centred on the curve point.
const tangent = (q: number, shift: number) => {
  const [a, b] = [Math.max(plot.qMin, q - 0.09), Math.min(plot.qMax, q + 0.09)];
  const y = crossEntropy(q) - shift;
  return `M${toX(a)} ${toY(y + slope(q) * (a - q))}L${toX(b)} ${toY(y + slope(q) * (b - q))}`;
};

export default function EquivalenceFigure() {
  const id = useId();
  const hydrated = useHydrated();
  const [q, setQ] = useState(0.3);
  const spring = useSpringValue(q);
  const x = useTransform(spring, toX);
  const yCross = useTransform(spring, v => toY(crossEntropy(v)));
  const yKl = useTransform(spring, v => toY(crossEntropy(v) - entropy));
  const tangentCross = useTransform(spring, v => tangent(v, 0));
  const tangentKl = useTransform(spring, v => tangent(v, entropy));
  const gapLabelX = useTransform(x, v => v + 8);
  const gapLabelY = useTransform([yCross, yKl], ([a, b]: number[]) => (a + b) / 2 + 5);
  const drag = dragHandlers(point => setQ(Math.round(Math.min(0.95, Math.max(0.05, fromX(point.x))) * 100) / 100));

  return (
    <figure className="explorer concept-figure" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header"><span className="explorer-equation">Same slope, a constant apart</span></div>
      <MotionFeatures>
        <svg viewBox="0 0 480 280" role="img" aria-label={`At q = ${q.toFixed(2)} both objectives have slope ${slope(q).toFixed(2)}; their gap is H(p) = ${entropy.toFixed(2)} nats.`} {...drag}>
          <line className="plot-axis" x1={plot.left} x2={plot.right} y1={plot.bottom} y2={plot.bottom} />
          <line className="concept-guide" x1={toX(p)} x2={toX(p)} y1={plot.top} y2={plot.bottom} />
          <text className="concept-tick" x={toX(p)} y={plot.bottom + 16} textAnchor="middle">q = p = 0.7</text>
          <text className="concept-tick" x={plot.left} y={plot.bottom + 16}>0</text>
          <text className="concept-tick" x={plot.right} y={plot.bottom + 16} textAnchor="end">1</text>
          <path className="concept-curve" d={curve(0)} />
          <path className="concept-curve concept-curve-alt" d={curve(entropy)} />
          <text className="concept-label" x={toX(0.9)} y={toY(crossEntropy(0.9)) - 12} textAnchor="end">cross-entropy</text>
          <text className="concept-label concept-label-muted" x={toX(0.9)} y={toY(crossEntropy(0.9) - entropy) - 12} textAnchor="end">forward KL</text>
          {hydrated && <>
            <m.line className="concept-gap" x1={x} x2={x} y1={yCross} y2={yKl} />
            <m.text className="concept-label" x={gapLabelX} y={gapLabelY}>H(p)</m.text>
            <m.path className="concept-tangent" d={tangentCross} />
            <m.path className="concept-tangent" d={tangentKl} />
            <m.circle className="concept-point" cx={x} cy={yCross} r="4" />
            <m.circle className="concept-point" cx={x} cy={yKl} r="4" />
            <m.circle className="concept-handle" cx={x} cy={plot.bottom} r="7" />
          </>}
        </svg>
      </MotionFeatures>
      <div className="explorer-control">
        <label htmlFor={`${id}-q`}>Predicted probability q <output aria-hidden="true">{q.toFixed(2)}</output></label>
        <input id={`${id}-q`} type="range" min="0.05" max="0.95" step="0.01" value={q} disabled={!hydrated} onChange={event => setQ(event.currentTarget.valueAsNumber)} />
      </div>
      <figcaption id={`${id}-caption`}>A binary classifier on inputs that are positive 70% of the time. Drag its prediction q: the two tangents stay parallel, because the curves differ only by the constant H(p), and both flatten at q = 0.7.</figcaption>
    </figure>
  );
}
