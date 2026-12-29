import type { ReactNode } from "react";
import { cva } from "class-variance-authority";
import { Icon } from "../icons/icon";
import { ICON } from "../icons/registry";
import { cn } from "../lib/cn";

const alertVariants = cva("flex gap-3 rounded-md border p-4 text-sm", {
  variants: {
    tone: {
      info: "border-info bg-info-subtle",
      success: "border-success bg-success-subtle",
      warning: "border-warning bg-warning-subtle",
      danger: "border-danger bg-danger-subtle",
      neutral: "border-line bg-raised",
    },
  },
  defaultVariants: { tone: "info" },
});

const ALERT_ICON = {
  info: ICON.statusInfo,
  success: ICON.statusSuccess,
  warning: ICON.statusWarning,
  danger: ICON.statusDanger,
  neutral: ICON.statusInfo,
} as const;

export type AlertTone = keyof typeof ALERT_ICON;

export type AlertProps = {
  tone?: AlertTone;
  title: string;
  children?: ReactNode;
  className?: string;
};

/** Danger alerts use `role="alert"`; other tones use `role="status"`. */
export function Alert({
  tone = "info",
  title,
  children,
  className,
}: AlertProps) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(alertVariants({ tone }), className)}
    >
      <Icon icon={ALERT_ICON[tone]} size="lg" />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="font-semibold text-fg">{title}</p>
        {children ? <div className="text-fg-secondary">{children}</div> : null}
      </div>
    </div>
  );
}

export const Callout = Alert;
