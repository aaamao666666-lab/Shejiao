import { useRef, useState } from 'react';

interface BottomSheetDragOptions {
  onDismiss: () => void;
  threshold?: number;
}

/**
 * Reusable pointer/touch downward swipe handler for pull-out bottom drawers.
 * Attach `handleProps` to the drawer's top drag handle / header bar.
 */
export function useBottomSheetDrag({
  onDismiss,
  threshold = 85,
}: BottomSheetDragOptions) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef<number | null>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    // Ignore clicks on buttons, links, inputs inside header
    const target = e.target as HTMLElement | null;
    if (target && target.closest('button, a, input, select, textarea')) return;
    startYRef.current = e.clientY;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (startYRef.current === null) return;
    const delta = e.clientY - startYRef.current;
    setDragY(delta > 0 ? delta : 0);
  };

  const finishDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (startYRef.current === null) return;
    const delta = e.clientY - startYRef.current;
    startYRef.current = null;
    setDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    if (delta >= threshold) {
      setDragY(0);
      onDismiss();
    } else {
      setDragY(0);
    }
  };

  return {
    dragY,
    dragging,
    sheetStyle: {
      transform: dragY > 0 ? `translateY(${dragY}px)` : undefined,
      transition: dragging ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
    } as React.CSSProperties,
    handleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
      style: { touchAction: 'none' } as React.CSSProperties,
    },
  };
}
