import { useEffect, useState } from 'react';

interface KeyboardViewportState {
  keyboardInset: number;
  viewportHeight: number;
  isKeyboardOpen: boolean;
}

const KEYBOARD_THRESHOLD_PX = 80;
const MOBILE_BREAKPOINT_PX = 640;

export function useKeyboardInset(active: boolean): KeyboardViewportState {
  const [state, setState] = useState<KeyboardViewportState>({
    keyboardInset: 0,
    viewportHeight: typeof window !== 'undefined' ? window.innerHeight : 0,
    isKeyboardOpen: false,
  });

  useEffect(() => {
    if (!active || typeof window === 'undefined') {
      setState((prev) =>
        prev.keyboardInset === 0 && !prev.isKeyboardOpen
          ? prev
          : {
              keyboardInset: 0,
              viewportHeight: typeof window !== 'undefined' ? window.innerHeight : 0,
              isKeyboardOpen: false,
            }
      );
      return;
    }

    const vv = window.visualViewport;
    let rafId: number | null = null;
    let baselineHeight = window.innerHeight;

    const measure = () => {
      rafId = null;
      const isMobileWidth = window.innerWidth < MOBILE_BREAKPOINT_PX;
      if (!vv || !isMobileWidth) {
        baselineHeight = window.innerHeight;
        setState((prev) =>
          prev.keyboardInset === 0 && !prev.isKeyboardOpen
            ? prev
            : { keyboardInset: 0, viewportHeight: window.innerHeight, isKeyboardOpen: false }
        );
        return;
      }

      if (window.innerHeight > baselineHeight) {
        baselineHeight = window.innerHeight;
      }

      const layoutHeight = Math.max(window.innerHeight, baselineHeight);
      const visibleBottom = vv.height + vv.offsetTop;
      const rawInset = Math.max(0, Math.round(layoutHeight - visibleBottom));
      const isKeyboardOpen = rawInset >= KEYBOARD_THRESHOLD_PX;
      const keyboardInset = isKeyboardOpen ? rawInset : 0;
      const viewportHeight = Math.round(vv.height);

      setState((prev) => {
        if (
          prev.keyboardInset === keyboardInset &&
          prev.viewportHeight === viewportHeight &&
          prev.isKeyboardOpen === isKeyboardOpen
        ) {
          return prev;
        }
        return { keyboardInset, viewportHeight, isKeyboardOpen };
      });
    };

    const scheduleMeasure = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener('resize', scheduleMeasure);
    vv?.addEventListener('resize', scheduleMeasure);
    vv?.addEventListener('scroll', scheduleMeasure);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleMeasure);
      vv?.removeEventListener('resize', scheduleMeasure);
      vv?.removeEventListener('scroll', scheduleMeasure);
    };
  }, [active]);

  return state;
}
