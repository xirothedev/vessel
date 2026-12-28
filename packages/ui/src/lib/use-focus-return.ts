"use client";

import { useCallback, useRef } from "react";

/**
 * Focus return for controlled overlays that have no Radix Trigger. Radix can
 * only restore focus to its own trigger, so a button-opened controlled dialog
 * would leave focus on `body`. Spread the handlers on `DialogPrimitive.Content`.
 */
export function useFocusReturn(enabled = true) {
  const previous = useRef<HTMLElement | null>(null);

  const onOpenAutoFocus = useCallback(() => {
    // Runs before Radix moves focus into the overlay.
    const active = document.activeElement;
    previous.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
  }, []);

  const onCloseAutoFocus = useCallback(
    (event: Event) => {
      const target = previous.current;
      previous.current = null;
      if (!enabled || !target?.isConnected) return;
      event.preventDefault();
      target.focus();
    },
    [enabled],
  );

  return { onOpenAutoFocus, onCloseAutoFocus };
}
