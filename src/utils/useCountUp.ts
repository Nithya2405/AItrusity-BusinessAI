import { useEffect, useRef, useState } from 'react';

export function useCountUp(target: number | null | undefined, durationMs = 560): number {
  const numericTarget = typeof target === 'number' && Number.isFinite(target) ? target : 0;
  const [displayValue, setDisplayValue] = useState<number>(numericTarget);
  const currentRef = useRef<number>(numericTarget);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || durationMs <= 0) {
      currentRef.current = numericTarget;
      setDisplayValue(numericTarget);
      return;
    }

    const startValue = currentRef.current;
    if (Math.abs(numericTarget - startValue) < 1e-6) {
      setDisplayValue(numericTarget);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = startValue + (numericTarget - startValue) * eased;
      currentRef.current = next;
      setDisplayValue(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        currentRef.current = numericTarget;
        setDisplayValue(numericTarget);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [numericTarget, durationMs]);

  return displayValue;
}
