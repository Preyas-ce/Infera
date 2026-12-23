import { motion } from 'motion/react';
import { SPRINGS } from '../utils/motion.js';

/**
 * ClarityPrismCore — Infera's signature dimensional violet crystal/prism core.
 * Constructed entirely with maintainable HTML/CSS 3D planes (no WebGL/Three.js).
 * Reacts to mode switches ('raw' vs 'structured') and pauses idle rotation offscreen
 * or under prefers-reduced-motion.
 */
export default function ClarityPrismCore({
  isStructured = true,
  inView = true,
  reducedMotion = false,
  className = '',
}) {
  const shouldAnimateIdle = inView && !reducedMotion;

  return (
    <div
      aria-hidden="true"
      className={`clarity-prism-root pointer-events-none select-none ${className}`}
      data-idle={shouldAnimateIdle ? 'true' : 'false'}
    >
      {/* Subtle violet ambient glow behind the prism */}
      <motion.div
        animate={{
          scale: isStructured ? 1.06 : 0.92,
          opacity: isStructured ? 0.72 : 0.45,
        }}
        transition={SPRINGS.prism}
        className="clarity-prism-aura"
      />

      {/* Concentric 3D orbital rings */}
      <div className="clarity-orbit clarity-orbit-outer">
        <span className="clarity-orbit-dot clarity-orbit-dot-citrus" />
      </div>
      <div className="clarity-orbit clarity-orbit-inner">
        <span className="clarity-orbit-dot clarity-orbit-dot-coral" />
      </div>

      {/* Dimensional violet prism (rotated cube + inner citrus refraction crystal) */}
      <motion.div
        animate={
          reducedMotion
            ? { scale: 1, rotateZ: isStructured ? 0 : -14 }
            : {
                scale: isStructured ? 1.02 : 0.92,
                rotateZ: isStructured ? 0 : -16,
              }
        }
        transition={SPRINGS.prism}
        className="clarity-prism-assembly"
      >
        <div className="clarity-prism-spin">
          <div className="clarity-prism-face clarity-prism-front" />
          <div className="clarity-prism-face clarity-prism-back" />
          <div className="clarity-prism-face clarity-prism-right" />
          <div className="clarity-prism-face clarity-prism-left" />
          <div className="clarity-prism-face clarity-prism-top" />
          <div className="clarity-prism-face clarity-prism-bottom" />

          {/* Glowing inner clarity core */}
          <div className="clarity-prism-core" />
        </div>
      </motion.div>
    </div>
  );
}
