import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/cn";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral: "border-line bg-raised text-fg-secondary",
        accent:
          "border-transparent bg-accent-subtle text-accent forced-colors:border-line",
        success:
          "border-transparent bg-success-subtle text-success forced-colors:border-line",
        warning:
          "border-transparent bg-warning-subtle text-warning forced-colors:border-line",
        danger:
          "border-transparent bg-danger-subtle text-danger forced-colors:border-line",
        info: "border-transparent bg-info-subtle text-info forced-colors:border-line",
        citation:
          "border-transparent bg-citation-subtle text-citation forced-colors:border-line",
        provenance:
          "border-transparent bg-provenance-subtle text-provenance forced-colors:border-line",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export type BadgeProps = ComponentProps<"span"> &
  VariantProps<typeof badgeVariants>;

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
