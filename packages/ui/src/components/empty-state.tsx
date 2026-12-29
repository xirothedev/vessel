import type { ReactNode } from "react";
import { RICH_ICON, RichIcon, type RichIconConcept } from "../icons/rich-icon";
import { cn } from "../lib/cn";

export type EmptyStateProps = {
  title: string;
  description?: string;
  icon?: RichIconConcept;
  /** Next-step action, usually a Button or link owned by the app. */
  action?: ReactNode;
  className?: string;
};

export function EmptyState({
  title,
  description,
  icon = "empty",
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-md border border-dashed border-line px-6 py-12 text-center",
        className,
      )}
    >
      <RichIcon icon={RICH_ICON[icon]} />
      <h2 className="text-lg font-semibold tracking-tight text-fg">{title}</h2>
      {description ? (
        <p className="max-w-prose text-sm text-fg-secondary">{description}</p>
      ) : null}
      {action}
    </div>
  );
}
