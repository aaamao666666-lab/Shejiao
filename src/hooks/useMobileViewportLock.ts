import { useEffect, useState } from 'react';

let activeModalLockCount = 0;
let savedScrollY = 0;

/**
 * Locks background document scrolling while a modal/overlay is open (supports
 * nested modals via reference counting) and tracks `window.visualViewport`
 * so opening the mobile keyboard never shifts headers or misaligns layouts.
 */
export function useMobileViewportLock(active: boolean) {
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

    const vv = window.visualViewport;
    const syncViewport = () => {
      if (!vv) return;
      const nextH = Math.round(vv.height);
      const nextTop = Math.max(0, Math.round(vv.offsetTop));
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
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('focusout', handleFocusOut);

    return () => {
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('focusout', handleFocusOut);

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
    };
  }, [active]);

  const viewportStyle: React.CSSProperties | undefined = vvBox
    ? {
        height: `${vvBox.height}px`,
        top: `${vvBox.offsetTop}px`,
      }
    : undefined;

  return {
    viewportStyle,
    viewportHeight: vvBox?.height ?? null,
    viewportOffsetTop: vvBox?.offsetTop ?? 0,
  };
}
