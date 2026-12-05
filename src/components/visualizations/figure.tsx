// Shared pieces for the interactive figures.
import { domAnimation, LazyMotion } from 'motion/react';
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';

// m.* elements bind motion values to the DOM once a feature set is loaded; domAnimation is the smallest.
export const MotionFeatures = ({ children }: { children: ReactNode }) => <LazyMotion features={domAnimation} strict>{children}</LazyMotion>;

// Geometry renders only after hydration: server and browser floats differ in the last digits.
export function useHydrated() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

// Keep the latest pointer position for the next paint, including the last move before release.
export function useSvgDrag(onPoint: (point: DOMPoint, pressed: boolean) => void, accept: (point: DOMPoint) => boolean = () => true) {
  const drag = useRef({ frame: 0, pending: null as (() => void) | null, pointer: null as number | null });
  useEffect(() => () => cancelAnimationFrame(drag.current.frame), []);
  const flush = () => {
    const state = drag.current;
    cancelAnimationFrame(state.frame);
    state.frame = 0;
    const latest = state.pending;
    state.pending = null;
    latest?.();
  };
  return {
    onPointerDown(event: PointerEvent<SVGSVGElement>) {
      const state = drag.current;
      if (state.pointer !== null || event.button !== 0) return;
      const svg = event.currentTarget;
      const matrix = svg.getScreenCTM();
      if (!matrix) return;
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      if (!accept(point)) return;
      flush();
      state.pointer = event.pointerId;
      svg.setPointerCapture(event.pointerId);
      onPoint(point, true);
    },
    onPointerMove(event: PointerEvent<SVGSVGElement>) {
      const state = drag.current;
      if (state.pointer !== event.pointerId) return;
      const { currentTarget: svg, clientX, clientY } = event;
      state.pending = () => {
        const matrix = svg.getScreenCTM();
        if (matrix) onPoint(new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse()), false);
      };
      if (!state.frame) state.frame = requestAnimationFrame(flush);
    },
    onLostPointerCapture(event: PointerEvent<SVGSVGElement>) {
      if (drag.current.pointer === event.pointerId) drag.current.pointer = null;
    },
  };
}
