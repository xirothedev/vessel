import type { ReactNode } from "react";
import { RICH_ICON, RichIcon } from "../icons/rich-icon";
import { cn } from "../lib/cn";

export type ErrorStateProps = {
  title: string;
  /** Outcome and next step in plain text. No secrets, stack traces, or SQL. */
  description?: string;
  /** Stable technical code key, for example `workspace_path_denied`. */
  code: string;
  requestId?: string;
  codeLabel: string;
  requestIdLabel: string;
  /** Retry or next-step action owned by the app. */
  action?: ReactNode;
  className?: string;
};

export function ErrorState({
  title,
  description,
  code,
  requestId,
  codeLabel,
  requestIdLabel,
  action,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      aria-live="assertive"
      className={cn(
        "flex flex-col items-center gap-3 rounded-md border border-danger bg-danger-subtle px-6 py-10 text-center",
        className,
      )}
    >
      <RichIcon icon={RICH_ICON.error} className="text-danger" />
      <h2 className="text-lg font-semibold tracking-tight text-fg">{title}</h2>
      {description ? (
        <p className="max-w-prose text-sm text-fg-secondary">{description}</p>
      ) : null}
      <dl className="flex flex-wrap justify-center gap-x-6 gap-y-1 text-xs text-fg-secondary">
        <div className="flex gap-1.5">
          <dt>{codeLabel}</dt>
          <dd className="font-mono text-fg">{code}</dd>
        </div>
        {requestId ? (
          <div className="flex gap-1.5">
            <dt>{requestIdLabel}</dt>
            <dd className="font-mono text-fg">{requestId}</dd>
          </div>
        ) : null}
      </dl>
      {action}
    </div>
  );
}
