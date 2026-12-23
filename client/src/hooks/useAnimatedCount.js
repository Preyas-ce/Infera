import { useEffect, useState } from 'react';

/**
 * Smoothly animates a numeric count into its real target value via requestAnimationFrame.
 * Immediately returns the exact target value when prefers-reduced-motion is enabled.
 */
export function useAnimatedCount(target, durationMs = 420) {
  const numericTarget = Number.isFinite(target) ? target : 0;
  const [displayValue, setDisplayValue] = useState(numericTarget);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced || durationMs <= 0) {
      setDisplayValue(numericTarget);
      return undefined;
    }

    const startTime = performance.now();
    const startValue = 0;
    let rafId = null;

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(startValue + (numericTarget - startValue) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [numericTarget, durationMs]);

  return displayValue;
}
