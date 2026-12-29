import { useId, type ReactNode } from "react";
import { cn } from "../lib/cn";

export type FormFieldControlProps = {
  id: string;
  "aria-describedby": string | undefined;
  invalid: boolean;
};

export type FormFieldProps = {
  label: string;
  hint?: string;
  /** Plain-text error with outcome and next step. Announced to assistive tech. */
  error?: string;
  className?: string;
  children: (control: FormFieldControlProps) => ReactNode;
};

export function FormField({
  label,
  hint,
  error,
  className,
  children,
}: FormFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {label}
      </label>
      {children({
        id,
        "aria-describedby": describedBy || undefined,
        invalid: Boolean(error),
      })}
      {hint ? (
        <p id={hintId} className="text-xs text-fg-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
