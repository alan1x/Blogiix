import { useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import { useEffect } from 'react';

// A spring that follows a plain React value, so figures glide between states instead of jumping.
// Updates go straight to the DOM through motion values, without re-rendering React on every frame.
export function useSpringValue(value: number) {
  const target = useMotionValue(value);
  const spring = useSpring(target, { stiffness: 320, damping: 34, mass: 0.6 });
  const reduced = useReducedMotion();
  useEffect(() => {
    if (reduced) spring.jump(value);
    target.set(value);
  }, [value, reduced]);
  return spring;
}
