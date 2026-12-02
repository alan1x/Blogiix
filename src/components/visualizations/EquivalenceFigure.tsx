import { animate, useInView, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import * as m from 'motion/react-m';
import { useEffect, useId, useRef, useState } from 'react';
import { MotionFeatures, useHydrated } from './figure';

// A binary classifier on inputs that are positive 70% of the time, p = 0.7. Cross-entropy and forward KL differ by the constant H(p),
// so at every q their slopes, the gradients, are identical.
const p = 0.7;
const entropy = -p * Math.log(p) - (1 - p) * Math.log(1 - p);
const crossEntropy = (q: number) => -p * Math.log(q) - (1 - p) * Math.log(1 - q);
const slope = (q: number) => -p / q + (1 - p) / (1 - q);

const plot = { left: 36, right: 470, top: 12, bottom: 250, qMin: 0.03, qMax: 0.97, yMax: 3 };
const toX = (q: number) => plot.left + (q - plot.qMin) / (plot.qMax - plot.qMin) * (plot.right - plot.left);
const toY = (y: number) => plot.bottom - Math.min(y, plot.yMax) / plot.yMax * (plot.bottom - plot.top);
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
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { amount: 0.25 });
  const reduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const spring = useMotionValue(0.15);
  useEffect(() => {
    if (reduced) { spring.set(p); return; }
    if (!inView) { spring.set(0.15); return; }
    if (paused) return;
    const start = spring.get();
    const animation = animate(spring, [start, p, p, 0.94, p, p, start], {
      duration: 14, times: [0, 0.25, 0.35, 0.55, 0.75, 0.85, 1], repeat: Infinity, ease: 'easeInOut',
    });
    return () => animation.stop();
  }, [inView, paused, reduced, spring]);
  const x = useTransform(spring, toX);
  const yCross = useTransform(spring, v => toY(crossEntropy(v)));
  const yKl = useTransform(spring, v => toY(crossEntropy(v) - entropy));
  const tangentCross = useTransform(spring, v => tangent(v, 0));
  const tangentKl = useTransform(spring, v => tangent(v, entropy));
  const gapLabelX = useTransform(x, v => v - 8);
  const gapLabelY = useTransform([yCross, yKl], ([a, b]: number[]) => (a + b) / 2 + 5);
  const crossValue = useTransform(spring, value => crossEntropy(value).toFixed(3));
  const klValue = useTransform(spring, value => Math.max(0, crossEntropy(value) - entropy).toFixed(3));

  return (
    <figure ref={ref} className="explorer concept-figure" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header"><span className="explorer-equation">One prediction, the same best fit</span></div>
      <MotionFeatures>
        <svg viewBox="0 0 480 280" role="img" aria-label="Animated prediction moving toward and away from 0.7. Cross-entropy and KL have identical slopes and differ by the fixed entropy, 0.611 nats.">
          <line className="plot-axis" x1={plot.left} x2={plot.right} y1={plot.bottom} y2={plot.bottom} />
          {[0, 1, 2].map(value => <g key={value}>
            <text className="concept-tick" x={plot.left - 8} y={toY(value) + 4} textAnchor="end">{value}</text>
          </g>)}
          <text className="concept-tick" x={plot.left} y={plot.top}>loss · nats</text>
          <line className="concept-guide" x1={plot.left} x2={plot.right} y1={toY(entropy)} y2={toY(entropy)} />
          <text className="concept-tick" x={plot.left + 8} y={toY(entropy) - 8}>entropy floor</text>
          <line className="concept-guide" x1={toX(p)} x2={toX(p)} y1={plot.top} y2={plot.bottom} />
          <text className="concept-tick" x={toX(p)} y={plot.bottom + 16} textAnchor="middle">q = p = 0.7</text>
          <text className="concept-tick" x={plot.left} y={plot.bottom + 16}>0</text>
          <text className="concept-tick" x={plot.right} y={plot.bottom + 16} textAnchor="end">1</text>
          <path className="concept-curve" d={curve(0)} />
          <path className="concept-curve concept-curve-alt" d={curve(entropy)} />
          <text className="concept-label" x={toX(0.9)} y={toY(crossEntropy(0.9)) - 12} textAnchor="end">NLL / cross-entropy</text>
          <text className="concept-label concept-label-muted" x={toX(0.9)} y={toY(crossEntropy(0.9) - entropy) - 12} textAnchor="end">forward KL</text>
          {hydrated && <>
            <m.line className="concept-gap" x1={x} x2={x} y1={yCross} y2={yKl} />
            <m.text className="concept-label" x={gapLabelX} y={gapLabelY} textAnchor="end">H(p)</m.text>
            <m.path className="concept-tangent" d={tangentCross} />
            <m.path className="concept-tangent" d={tangentKl} />
            <m.circle className="concept-point" cx={x} cy={yCross} r="4" />
            <m.circle className="concept-point" cx={x} cy={yKl} r="4" />
          </>}
        </svg>
      {hydrated && !reduced && <button type="button" onClick={() => setPaused(!paused)}>{paused ? 'Play animation' : 'Pause animation'}</button>}
      <dl className="equivalence-values">
        <div><dt>Cross-entropy</dt><dd><m.output data-testid="cross-entropy">{crossValue}</m.output></dd></div>
        <div><dt>Entropy</dt><dd>{entropy.toFixed(3)}</dd></div>
        <div><dt>KL gap</dt><dd><m.output data-testid="kl-gap">{klValue}</m.output></dd></div>
      </dl>
      </MotionFeatures>
      <figcaption id={`${id}-caption`}>Watch the prediction approach 0.7, overshoot, and return. Cross-entropy touches the entropy floor exactly when KL reaches zero. The tangents stay parallel throughout: both objectives give the same direction for learning. With reduced motion, the figure rests at the optimum. Values are in nats.</figcaption>
    </figure>
  );
}
