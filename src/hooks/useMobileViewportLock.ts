import type { CSSProperties } from 'react';
import { useEffect, useState } from 'react';

let activeModalLockCount = 0;
let savedScrollY = 0;

interface ViewportLockOptions {
  lockBody?: boolean;
  trackOffsetTop?: boolean;
}

/**
 * Locks background document scrolling while a modal/overlay is open (supports
 * nested modals via reference counting) and tracks `window.visualViewport`
 * so opening the mobile keyboard never shifts headers or misaligns layouts.
 */
export function useMobileViewportLock(
  active: boolean,
  options: ViewportLockOptions = {}
) {
  const { lockBody = true, trackOffsetTop = true } = options;
  const [vvBox, setVvBox] = useState<{ height: number; offsetTop: number } | null>(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return null;
    return {
      height: Math.round(window.visualViewport.height),
      offsetTop: Math.max(0, Math.round(window.visualViewport.offsetTop)),
    };
  });

  useEffect(() => {
    if (!active || typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    let didLockBody = false;
    if (lockBody) {
      if (activeModalLockCount === 0) {
        savedScrollY = window.scrollY || window.pageYOffset || 0;
        const body = document.body;
        body.style.position = 'fixed';
        body.style.top = `-${savedScrollY}px`;
        body.style.left = '0';
        body.style.right = '0';
        body.style.width = '100%';
      }
      activeModalLockCount += 1;
      didLockBody = true;
    }

    const vv = window.visualViewport;
    const syncViewport = () => {
      if (!vv) return;
      const nextH = Math.round(vv.height);
      const nextTop = trackOffsetTop ? Math.max(0, Math.round(vv.offsetTop)) : 0;
      setVvBox((prev) =>
        prev && prev.height === nextH && prev.offsetTop === nextTop
          ? prev
          : { height: nextH, offsetTop: nextTop }
      );
    };

    const handleFocusOut = () => {
      window.setTimeout(() => {
        const ae = document.activeElement;
        const stillInput =
          ae instanceof HTMLElement &&
          (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT');
        if (!stillInput) {
          syncViewport();
        }
      }, 60);
    };

    syncViewport();
    vv?.addEventListener('resize', syncViewport);
    if (trackOffsetTop) {
      vv?.addEventListener('scroll', syncViewport);
    }
    window.addEventListener('focusout', handleFocusOut);

    return () => {
      vv?.removeEventListener('resize', syncViewport);
      if (trackOffsetTop) {
        vv?.removeEventListener('scroll', syncViewport);
      }
      window.removeEventListener('focusout', handleFocusOut);

      if (didLockBody) {
        activeModalLockCount = Math.max(0, activeModalLockCount - 1);
        if (activeModalLockCount === 0) {
          const body = document.body;
          body.style.position = '';
          body.style.top = '';
          body.style.left = '';
          body.style.right = '';
          body.style.width = '';
          window.scrollTo(0, savedScrollY);
        }
      }
    };
  }, [active, lockBody, trackOffsetTop]);

  const viewportStyle: CSSProperties | undefined = vvBox
    ? {
        height: `${vvBox.height}px`,
        top: trackOffsetTop ? `${vvBox.offsetTop}px` : '0px',
      }
    : undefined;

  return {
    viewportStyle,
    viewportHeight: vvBox?.height ?? null,
    viewportOffsetTop: vvBox?.offsetTop ?? 0,
  };
}
