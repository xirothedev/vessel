"use client";

import { useCallback, useEffect, useState } from "react";

export type CopyStatus = "idle" | "copied" | "failed";

/** Copies text and reports the result. Clipboard failure becomes `failed`, never a silent no-op. */
export function useCopy(resetMs = 2000): {
  status: CopyStatus;
  copy: (text: string) => void;
} {
  const [status, setStatus] = useState<CopyStatus>("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => setStatus("idle"), resetMs);
    return () => clearTimeout(timer);
  }, [status, resetMs]);

  const copy = useCallback((text: string) => {
    const clipboard =
      typeof navigator === "undefined" ? undefined : navigator.clipboard;
    if (!clipboard) {
      setStatus("failed");
      return;
    }
    clipboard.writeText(text).then(
      () => setStatus("copied"),
      () => setStatus("failed"),
    );
  }, []);

  return { status, copy };
}
