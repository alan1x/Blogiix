import { domAnimation, LazyMotion } from 'motion/react';
import type { ReactNode } from 'react';

// m.* components only bind motion values to the DOM once a feature set is loaded; domAnimation is the
// smallest set that does, far lighter than the full motion.* bundle.
export const MotionFeatures = ({ children }: { children: ReactNode }) => <LazyMotion features={domAnimation} strict>{children}</LazyMotion>;
