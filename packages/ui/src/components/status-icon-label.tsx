import { cva, type VariantProps } from "class-variance-authority";
import { Icon } from "../icons/icon";
import { ICON, type IconConcept } from "../icons/registry";
import { cn } from "../lib/cn";

export const STATUS = {
  success: { icon: "statusSuccess", tone: "success" },
  warning: { icon: "statusWarning", tone: "warning" },
  danger: { icon: "statusDanger", tone: "danger" },
  info: { icon: "statusInfo", tone: "info" },
  pending: { icon: "statusPending", tone: "neutral" },
  queued: { icon: "statusQueued", tone: "neutral" },
  running: { icon: "statusRunning", tone: "info" },
  canceled: { icon: "statusCanceled", tone: "neutral" },
} as const satisfies Record<string, { icon: IconConcept; tone: string }>;

export type StatusKind = keyof typeof STATUS;

const statusVariants = cva(
  "inline-flex items-center gap-1.5 text-sm font-medium",
  {
    variants: {
      tone: {
        neutral: "text-fg-secondary",
        success: "text-success",
        warning: "text-warning",
        danger: "text-danger",
        info: "text-info",
      },
    },
  },
);

export type StatusIconLabelProps = VariantProps<typeof statusVariants> & {
  status: StatusKind;
  /** Visible text. Status never relies on color alone. */
  label: string;
  className?: string;
};

export function StatusIconLabel({
  status,
  label,
  className,
}: StatusIconLabelProps) {
  const config = STATUS[status];
  return (
    <span className={cn(statusVariants({ tone: config.tone }), className)}>
      <Icon icon={ICON[config.icon]} spin={status === "running"} />
      {label}
    </span>
  );
}
