import { useEffect, useState } from 'react';

/**
 * Infera Motion Design Language — Phase 4.1
 * Centralized easing curves, spring physics, and reusable transitions.
 * Strictly uses open-source MIT-licensed Motion primitives.
 */

export const EASE_CLARITY = [0.22, 1, 0.36, 1];
export const EASE_EXIT = [0.4, 0, 1, 1];

export const SPRINGS = {
  /** Fast, crisp feedback for buttons, chips, checkboxes */
  snappy: { type: 'spring', stiffness: 460, damping: 32, mass: 0.7 },
  /** Tactile interactive movement for cards and focus panels */
  tactile: { type: 'spring', stiffness: 320, damping: 28, mass: 0.85 },
  /** Weighted pointer-tracking 3D tilt (zero jitter, fluid settle) */
  tilt: { stiffness: 190, damping: 26, mass: 0.65 },
  /** Coordinated 3D depth plane transforms */
  depth: { type: 'spring', stiffness: 210, damping: 26, mass: 1 },
  /** Smooth layout reordering for checklists and questions */
  layout: { type: 'spring', stiffness: 340, damping: 30, mass: 0.8 },
  /** Measured central prism response */
  prism: { type: 'spring', stiffness: 170, damping: 22, mass: 1.05 },
};

export const TRANSITIONS = {
  fast: { duration: 0.18, ease: EASE_CLARITY },
  sectionEnter: { duration: 0.42, ease: EASE_CLARITY },
  exit: { duration: 0.2, ease: EASE_EXIT },
  view: { duration: 0.28, ease: EASE_CLARITY },
  heroItem: { duration: 0.48, ease: EASE_CLARITY },
  depth: SPRINGS.depth,
  layout: SPRINGS.layout,
};

export const VIEWPORT_ONCE = { once: true, amount: 0.2 };

export const HERO_CONTAINER_VARIANTS = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.02,
    },
  },
};

export const HERO_ITEM_VARIANTS = {
  hidden: { opacity: 0, y: 14 },
  visible: {
    opacity: 1,
    y: 0,
    transition: TRANSITIONS.heroItem,
  },
};

export const PANEL_COLLAPSE_VARIANTS = {
  hidden: { opacity: 0, y: -6, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: SPRINGS.tactile,
  },
  exit: {
    opacity: 0,
    y: -4,
    scale: 0.985,
    transition: TRANSITIONS.exit,
  },
};

export const LIST_ITEM_VARIANTS = {
  hidden: { opacity: 0, y: 10, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: SPRINGS.tactile,
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: -6,
    transition: TRANSITIONS.exit,
  },
};

/**
 * Reactively detects coarse-pointer (touch) devices and prefers-reduced-motion.
 * Used to disable pointer-follow 3D tilt, scroll parallax, and continuous loops cleanly.
 */
export function usePointerCapability() {
  const getSnapshot = () => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return { isTouch: false, reducedMotion: false, canTilt: false };
    }
    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return {
      isTouch,
      reducedMotion,
      canTilt: !isTouch && !reducedMotion,
    };
  };

  const [capability, setCapability] = useState(getSnapshot);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;

    const coarseMedia = window.matchMedia('(pointer: coarse)');
    const reducedMedia = window.matchMedia('(prefers-reduced-motion: reduce)');

    const handleChange = () => {
      setCapability({
        isTouch: coarseMedia.matches,
        reducedMotion: reducedMedia.matches,
        canTilt: !coarseMedia.matches && !reducedMedia.matches,
      });
    };

    handleChange();
    coarseMedia.addEventListener?.('change', handleChange);
    reducedMedia.addEventListener?.('change', handleChange);

    return () => {
      coarseMedia.removeEventListener?.('change', handleChange);
      reducedMedia.removeEventListener?.('change', handleChange);
    };
  }, []);

  return capability;
}
