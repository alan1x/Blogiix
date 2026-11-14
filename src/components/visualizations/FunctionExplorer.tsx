import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

const format = (value: number) => new Intl.NumberFormat('en-GB', {
  maximumFractionDigits: 1,
}).format(Object.is(value, -0) ? 0 : value).replace('-', '−');

const plot = { left: 48, right: 616, top: 20, bottom: 360 };
const toX = (x: number) => plot.left + (x + 4) / 8 * (plot.right - plot.left);
const toY = (y: number) => plot.bottom - (y + 9) / 18 * (plot.bottom - plot.top);
const xTicks = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
const yTicks = [-8, -6, -4, -2, 0, 2, 4, 6, 8];

export default function FunctionExplorer() {
  const id = useId();
  const [ready, setReady] = useState(false);
  const [slope, setSlope] = useState(1);
  const [intercept, setIntercept] = useState(0);
  const [x, setX] = useState(1);
  const dragging = useRef(false);
  const y = slope * x + intercept;
  const coordinates = `(${format(x)}, ${format(y)})`;

  useEffect(() => setReady(true), []);

  function movePoint(event: PointerEvent<SVGGElement>) {
    const matrix = event.currentTarget.ownerSVGElement?.getScreenCTM();
    if (!matrix) return;
    const position = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const next = (position.x - plot.left) / (plot.right - plot.left) * 8 - 4;
    setX(Math.max(-3, Math.min(3, Math.round(next * 10) / 10)));
  }

  function onPointKeyDown(event: KeyboardEvent<SVGGElement>) {
    let next: number;
    switch (event.key) {
      case 'ArrowLeft': case 'ArrowDown': next = x - 0.1; break;
      case 'ArrowRight': case 'ArrowUp': next = x + 0.1; break;
      case 'PageDown': next = x - 0.5; break;
      case 'PageUp': next = x + 0.5; break;
      case 'Home': next = -3; break;
      case 'End': next = 3; break;
      default: return;
    }
    event.preventDefault();
    setX(Math.max(-3, Math.min(3, Math.round(next * 10) / 10)));
  }

  return (
    <figure className="explorer" aria-labelledby={`${id}-caption`}>
      <div className="explorer-header">
        <output className="explorer-equation" data-testid="equation" aria-live="off">
          y = {format(slope)}x {intercept < 0 ? '−' : '+'} {format(Math.abs(intercept))}
        </output>
        <span className="explorer-coordinates">Point <output data-testid="coordinates" aria-live="off">{coordinates}</output></span>
      </div>
      <svg viewBox="0 0 640 400" role="group" aria-label="Graph of the linear function" aria-describedby={`${id}-instructions`}>
        <desc>A line with slope {format(slope)} and vertical intercept {format(intercept)}. The marked point is at {coordinates}.</desc>
        <defs>
          <clipPath id={`${id}-plot`}><rect x={plot.left} y={plot.top} width={plot.right - plot.left} height={plot.bottom - plot.top} /></clipPath>
        </defs>
        <g aria-hidden="true">
          {xTicks.map(tick => (
            <g key={tick}>
              <line className={tick === 0 ? 'plot-axis' : 'plot-grid'} x1={toX(tick)} x2={toX(tick)} y1={plot.top} y2={plot.bottom} />
              <text className="plot-tick" x={toX(tick)} y={382} textAnchor="middle">{format(tick)}</text>
            </g>
          ))}
          {yTicks.map(tick => (
            <g key={tick}>
              <line className={tick === 0 ? 'plot-axis' : 'plot-grid'} x1={plot.left} x2={plot.right} y1={toY(tick)} y2={toY(tick)} />
              <text className="plot-tick" x={32} y={toY(tick) + 4} textAnchor="end">{format(tick)}</text>
            </g>
          ))}
          <text className="plot-tick" x={630} y={toY(0) + 4}>x</text>
          <text className="plot-tick" x={toX(0) + 10} y={14}>y</text>
          <g clipPath={`url(#${id}-plot)`}>
            <line className="plot-line" x1={toX(-4)} y1={toY(slope * -4 + intercept)} x2={toX(4)} y2={toY(slope * 4 + intercept)} />
            <path className="plot-guide" fill="none" d={`M ${toX(x)} ${toY(0)} V ${toY(y)} H ${toX(0)}`} />
          </g>
        </g>
        <g
          className="plot-point"
          role="slider"
          aria-label="Point x position"
          aria-orientation="horizontal"
          aria-valuemin={-3}
          aria-valuemax={3}
          aria-valuenow={x}
          aria-valuetext={`x: ${format(x)}; y: ${format(y)}`}
          aria-disabled={!ready}
          tabIndex={ready ? 0 : -1}
          transform={`translate(${toX(x)}, ${toY(y)})`}
          onKeyDown={onPointKeyDown}
          onPointerDown={event => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.focus();
            dragging.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
            movePoint(event);
          }}
          onPointerMove={event => { if (dragging.current) movePoint(event); }}
          onPointerUp={() => { dragging.current = false; }}
          onPointerCancel={() => { dragging.current = false; }}
          onLostPointerCapture={() => { dragging.current = false; }}
        >
          <circle className="point-hit" r={24} />
          <circle className="point-halo" r={24} />
          <circle className="point-dot" r={7} />
        </g>
      </svg>
      <div className="explorer-controls">
        <div className="explorer-control">
          <label htmlFor={`${id}-slope`}>Slope m <output htmlFor={`${id}-slope`} aria-hidden="true">{format(slope)}</output></label>
          <input id={`${id}-slope`} type="range" min={-2} max={2} step={0.1} value={slope} disabled={!ready} onChange={event => setSlope(event.currentTarget.valueAsNumber)} />
        </div>
        <div className="explorer-control">
          <label htmlFor={`${id}-intercept`}>Intercept b <output htmlFor={`${id}-intercept`} aria-hidden="true">{format(intercept)}</output></label>
          <input id={`${id}-intercept`} type="range" min={-2} max={2} step={0.1} value={intercept} disabled={!ready} onChange={event => setIntercept(event.currentTarget.valueAsNumber)} />
        </div>
        <button type="button" disabled={!ready} onClick={() => { setSlope(1); setIntercept(0); setX(1); }}>Reset</button>
      </div>
      <figcaption id={`${id}-caption`}>
        <span id={`${id}-instructions`}>Adjust the controls or drag the point. On the focused point, use the arrow keys; Home and End move to either end.</span>
      </figcaption>
      <noscript>Enable JavaScript to explore the figure.</noscript>
    </figure>
  );
}
