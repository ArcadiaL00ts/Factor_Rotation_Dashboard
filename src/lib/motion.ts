import type { Transition } from "motion/react";

export const spring = {
  snappy: { type: "spring", stiffness: 440, damping: 34 } as Transition,
  soft: { type: "spring", stiffness: 260, damping: 30 } as Transition,
  gentle: { type: "spring", stiffness: 150, damping: 24 } as Transition,
};

export const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: (i = 0) => ({ opacity: 1, y: 0, transition: { ...spring.gentle, delay: 0.05 * i } }),
};
