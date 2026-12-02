import { useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import { useId, useState } from 'react';
import { MotionFeatures, useHydrated } from './figure';

const best = 0.65;
const logLikelihood = (theta: number) => -0.25 - 6 * (theta - best) ** 2;
const stages = [
  { name: 'Likelihood', action: 'Likelihood', expression: 'L(θ)', min: 0, max: 1, ticks: [0, 0.5, 1], value: (theta: number) => Math.exp(logLikelihood(theta)) },
  { name: 'Log likelihood', action: 'Take log', expression: 'ln L(θ)', min: -3, max: 0, ticks: [-3, -2, -1, 0], value: logLikelihood },
  { name: 'Negative log-likelihood', action: 'Negate', expression: '−ln L(θ)', min: 0, max: 3, ticks: [0, 1, 2, 3], value: (theta: number) => -logLikelihood(theta) },
];
const toX = (theta: number) => 44 + theta * 404;
const toY = (value: number, stage: typeof stages[number]) => 250 - (value - stage.min) / (stage.max - stage.min) * 190;
const path = (stage: typeof stages[number]) => Array.from({ length: 121 }, (_, i) => {
  const theta = i / 120;
  return `${i ? 'L' : 'M'}${toX(theta).toFixed(2)} ${toY(stage.value(theta), stage).toFixed(2)}`;
}).join(' ');

export default function LikelihoodFigure() {
  const id = useId();
  const ready = useHydrated();
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const stage = stages[step];
  const optimum = step === 2 ? 'minimum' : 'maximum';

  return (
    <figure className="explorer likelihood-explorer" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header"><span className="explorer-equation">A peak becomes a valley</span></div>
      <div className="derivation-steps" aria-label="Transform the objective">
        {stages.map((item, index) => <button key={item.action} type="button" aria-pressed={step === index} disabled={!ready} onClick={() => setStep(index)}>{item.action}</button>)}
      </div>
      <MotionFeatures>
        <svg viewBox="0 0 480 292" role="img" aria-label={`${stage.name}: ${optimum} at θ = 0.65. The vertical scale changes between steps.`}>
          <text className="concept-label" x="44" y="30">{stage.expression}</text>
          <line className="plot-axis" x1="44" x2="448" y1="250" y2="250" />
          <line className="concept-guide" x1={toX(best)} x2={toX(best)} y1="50" y2="250" />
          {stage.ticks.map(value => <text key={value} className="concept-tick" x="34" y={toY(value, stage) + 4} textAnchor="end">{value}</text>)}
          {[0, best, 1].map(theta => <text key={theta} className="concept-tick" x={toX(theta)} y="272" textAnchor="middle">{theta === best ? 'θ = 0.65' : theta}</text>)}
          {ready && <>
            <m.path className="concept-curve" initial={false} animate={{ d: path(stage) }} transition={{ duration: reduced ? 0 : 1.1, ease: 'easeInOut' }} />
            <m.circle className="concept-point" cx={toX(best)} r="5" initial={false} animate={{ cy: toY(stage.value(best), stage) }} transition={{ duration: reduced ? 0 : 1.1, ease: 'easeInOut' }} />
          </>}
        </svg>
      </MotionFeatures>
      <p className="derivation-status" aria-live="polite"><span data-testid="likelihood-stage">{stage.name}</span> · <span data-testid="likelihood-optimum">{optimum} at θ = 0.65</span></p>
      <figcaption id={`${id}-caption`}>Taking the log reshapes the curve but keeps its peak. Negating turns that peak into a valley. Follow the three steps: the best parameter stays fixed. Vertical scales change to keep each shape readable.</figcaption>
    </figure>
  );
}
