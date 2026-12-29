import type { FormEventHandler, ReactNode } from "react";
import { cn } from "../lib/cn";
import { Button } from "./button";

export type RouteEditorProps = {
  title: string;
  description?: string;
  /** Form fields. Use native submission; custom Enter handlers must be IME-safe. */
  children: ReactNode;
  onSubmit: FormEventHandler<HTMLFormElement>;
  submitLabel: string;
  cancelLabel: string;
  onCancel: () => void;
  submitting?: boolean;
  /** Error state or alert shown above the actions. */
  status?: ReactNode;
  className?: string;
};

/**
 * Shared shell for `/new` and `/[id]` editor routes. It owns layout and the
 * action bar only; apps own fields, schemas, and copy.
 */
export function RouteEditor({
  title,
  description,
  children,
  onSubmit,
  submitLabel,
  cancelLabel,
  onCancel,
  submitting = false,
  status,
  className,
}: RouteEditorProps) {
  return (
    <form
      onSubmit={onSubmit}
      aria-busy={submitting || undefined}
      className={cn("flex flex-col gap-6", className)}
    >
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-fg">
          {title}
        </h1>
        {description ? (
          <p className="text-sm text-fg-secondary">{description}</p>
        ) : null}
      </header>
      <div className="flex flex-col gap-4">{children}</div>
      {status}
      <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t border-line bg-background py-3">
        <Button variant="secondary" onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button type="submit" loading={submitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
