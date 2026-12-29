"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { cva } from "class-variance-authority";
import { ICON } from "../icons/registry";
import { cn } from "../lib/cn";
import { IconButton } from "./icon-button";

export type ToastTone = "neutral" | "success" | "warning" | "danger";

export type ToastInput = {
  title: string;
  description?: string;
  tone?: ToastTone;
  /** Stable technical code key. Never put secrets or stack traces here. */
  code?: string;
  requestId?: string;
  /** Milliseconds before auto-dismiss. 0 keeps the toast until dismissed. */
  duration?: number;
};

type ToastItem = ToastInput & { id: number };

type ToastContextValue = {
  toast: (input: ToastInput) => number;
  dismiss: (id: number) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const toastVariants = cva(
  "pointer-events-auto flex items-start gap-3 rounded-md border bg-overlay p-3 text-sm shadow-popover animate-toast-in",
  {
    variants: {
      tone: {
        neutral: "border-line",
        success: "border-success",
        warning: "border-warning",
        danger: "border-danger",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

function ToastView({
  item,
  dismissLabel,
  onDismiss,
}: {
  item: ToastItem;
  dismissLabel: string;
  onDismiss: (id: number) => void;
}) {
  const { id, duration = 6000 } = item;
  useEffect(() => {
    if (duration === 0) return;
    const timer = setTimeout(() => onDismiss(id), duration);
    return () => clearTimeout(timer);
  }, [id, duration, onDismiss]);

  return (
    <li className={cn(toastVariants({ tone: item.tone }))}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="font-medium text-fg">{item.title}</p>
        {item.description ? (
          <p className="text-fg-secondary">{item.description}</p>
        ) : null}
        {item.code || item.requestId ? (
          <p className="flex flex-wrap gap-x-3 font-mono text-xs text-fg-muted">
            {item.code ? <span>{item.code}</span> : null}
            {item.requestId ? <span>{item.requestId}</span> : null}
          </p>
        ) : null}
      </div>
      <IconButton
        icon={ICON.close}
        label={dismissLabel}
        size="sm"
        onClick={() => onDismiss(id)}
      />
    </li>
  );
}

export type ToastProviderProps = {
  children: ReactNode;
  /** Accessible name for each dismiss button. Apps own the copy. */
  dismissLabel: string;
  /** Accessible name for the notification region. */
  regionLabel: string;
};

/**
 * Toasts are plain text with no leading glyph. The region is a polite
 * `role="status"` live region that stays mounted so announcements work.
 */
export function ToastProvider({
  children,
  dismissLabel,
  regionLabel,
}: ToastProviderProps) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const [nextId, setNextId] = useState(1);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = nextId;
      setNextId(id + 1);
      setItems((current) => [...current, { ...input, id }]);
      return id;
    },
    [nextId],
  );

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        aria-label={regionLabel}
        className="pointer-events-none fixed right-4 bottom-4 left-4 z-60 sm:left-auto sm:w-96"
      >
        <ol className="flex flex-col gap-2">
          {items.map((item) => (
            <ToastView
              key={item.id}
              item={item}
              dismissLabel={dismissLabel}
              onDismiss={dismiss}
            />
          ))}
        </ol>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToast must be used inside ToastProvider");
  return value;
}
