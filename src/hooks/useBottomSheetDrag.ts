import type React from 'react';

interface BottomSheetDragOptions {
  onDismiss: () => void;
  threshold?: number;
}

/**
 * Fixed modal layout contract: keeps all bottom sheets and drawers anchored
 * firmly inside the mobile viewport so accidental header touches never slide
 * or wobble the modal around.
 */
export function useBottomSheetDrag(_options: BottomSheetDragOptions) {
  return {
    dragY: 0,
    dragging: false,
    sheetStyle: undefined as React.CSSProperties | undefined,
    handleProps: {} as Record<string, never>,
  };
}
