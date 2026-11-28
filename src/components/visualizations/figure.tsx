// Shared pieces for the interactive figures.
import { domAnimation, LazyMotion, useReducedMotion, useSpring } from 'motion/react';
import { useEffect, useState, type PointerEvent, type ReactNode } from 'react';

// m.* elements bind motion values to the DOM once a feature set is loaded; domAnimation is the smallest.
export const MotionFeatures = ({ children }: { children: ReactNode }) => <LazyMotion features={domAnimation} strict>{children}</LazyMotion>;

// A spring that glides after a React value. Motion values update the DOM directly, without re-rendering.
export function useSpringValue(value: number) {
  const spring = useSpring(value, { stiffness: 320, damping: 34, mass: 0.6 });
  const reduced = useReducedMotion();
  useEffect(() => { reduced ? spring.jump(value) : spring.set(value); }, [value, reduced]);
  return spring;
}

// Geometry renders only after hydration: server and browser floats differ in the last digits.
export function useHydrated() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

// Pointer drags on an SVG, reported in viewBox coordinates. `accept` decides whether a press starts a drag.
export function dragHandlers(onPoint: (point: DOMPoint, pressed: boolean) => void, accept: (point: DOMPoint) => boolean = () => true) {
  const handle = (event: PointerEvent<SVGSVGElement>) => {
    const svg = event.currentTarget;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
    const pressed = event.type === 'pointerdown';
    if (pressed) {
      if (!accept(point)) return;
      svg.setPointerCapture(event.pointerId);
    } else if (!svg.hasPointerCapture(event.pointerId)) return;
    onPoint(point, pressed);
  };
  return { onPointerDown: handle, onPointerMove: handle };
}
