import { useEffect, useId, useRef, useState } from 'react';

const curve = Array.from({ length: 121 }, (_, index) => {
  const radians = index / 120 * Math.PI * 2;
  return `${index === 0 ? 'M' : 'L'} ${24 + index / 120 * 356} ${120 - Math.sin(radians) * 80}`;
}).join(' ');
const format = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function SineExplorer() {
  const id = useId();
  const figure = useRef<HTMLElement>(null);
  const [ready, setReady] = useState(false);
  const [running, setRunning] = useState(false);
  const [angle, setAngle] = useState(0);
  const radians = angle * Math.PI / 180;
  const height = Math.sin(radians);
  const y = 120 - height * 80;
  const x = 24 + angle / 360 * 356;

  useEffect(() => {
    setReady(true);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) setRunning(false);
    });
    if (figure.current) observer.observe(figure.current);
    const onVisibility = () => { if (document.hidden) setRunning(false); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    let frame: number;
    let previous: number | undefined;
    function tick(time: number) {
      if (previous !== undefined) {
        const elapsed = time - previous;
        setAngle(current => (current + elapsed * 0.036) % 360);
      }
      previous = time;
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running]);

  return (
    <figure className="explorer sine-explorer" ref={figure} aria-labelledby={`${id}-caption`}>
      <div className="explorer-header">
        <span className="explorer-equation">sin(θ) = <output data-testid="sine-value" aria-live="off">{format.format(Math.abs(height) < 0.005 ? 0 : height).replace('-', '−')}</output></span>
        <span className="explorer-coordinates">θ = {Math.round(angle)}°</span>
      </div>
      <div className="sine-diagram">
        <div>
          <p className="sine-label">A point makes one turn</p>
          <svg viewBox="0 0 240 240" role="img" aria-label="A point moving around a circle">
            <line className="plot-grid" x1="20" x2="220" y1="120" y2="120" />
            <line className="plot-grid" x1="120" x2="120" y1="20" y2="220" />
            <circle className="sine-circle" cx="120" cy="120" r="80" />
            <line className="plot-axis" x1="120" y1="120" x2={120 + Math.cos(radians) * 80} y2={y} />
            <line className="plot-guide" x1={120 + Math.cos(radians) * 80} x2="240" y1={y} y2={y} />
            <circle className="point-dot" cx={120 + Math.cos(radians) * 80} cy={y} r="6" />
            <text className="plot-tick" x="105" y="44" textAnchor="end">1</text>
            <text className="plot-tick" x="105" y="204" textAnchor="end">−1</text>
          </svg>
        </div>
        <div>
          <p className="sine-label">Its height traces a wave</p>
          <svg viewBox="0 0 400 240" role="img" aria-label="Point height: a sine wave">
            <desc>The height is zero at 0°, one at 90°, zero at 180° and minus one at 270°.</desc>
            {[-1, 0, 1].map(value => <g key={value}>
              <line className={value === 0 ? 'plot-axis' : 'plot-grid'} x1="24" x2="380" y1={120 - value * 80} y2={120 - value * 80} />
              <text className="plot-tick" x="14" y={124 - value * 80} textAnchor="end">{value}</text>
            </g>)}
            {[0, 90, 180, 270, 360].map(degrees => <text key={degrees} className="plot-tick" x={24 + degrees / 360 * 356} y="225" textAnchor="middle">{degrees}°</text>)}
            <path className="sine-reference" d={curve} />
            <path className="plot-line" d={curve} pathLength="1" strokeDasharray={`${angle / 360} 1`} />
            <line className="plot-guide" x1="24" x2={x} y1={y} y2={y} />
            <line className="plot-guide" x1={x} x2={x} y1="120" y2={y} />
            <circle className="point-dot" cx={x} cy={y} r="6" />
          </svg>
        </div>
      </div>
      <div className="explorer-controls sine-controls">
        <div className="explorer-control">
          <label htmlFor={`${id}-angle`}>Rotation angle <output htmlFor={`${id}-angle`} aria-hidden="true">{Math.round(angle)}°</output></label>
          <input id={`${id}-angle`} type="range" min="0" max="360" step="1" value={angle} disabled={!ready} onChange={event => { setRunning(false); setAngle(event.currentTarget.valueAsNumber); }} />
        </div>
        <button type="button" disabled={!ready} onClick={() => setRunning(!running)}>{running ? 'Pause' : 'Play'}</button>
        <button type="button" disabled={!ready} onClick={() => { setRunning(false); setAngle(0); }}>Restart</button>
      </div>
      <figcaption id={`${id}-caption`}>The same point, two ways to see it. Play a turn or adjust the angle with the slider and arrow keys. The animation starts paused.</figcaption>
      <noscript>Enable JavaScript to play or explore the animation.</noscript>
    </figure>
  );
}
