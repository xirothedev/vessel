import type { LucideIcon } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/cn";

const iconVariants = cva("shrink-0", {
  variants: {
    size: { sm: "size-3.5", md: "size-4", lg: "size-5", xl: "size-6" },
    spin: { true: "animate-spin motion-reduce:animate-none", false: "" },
  },
  defaultVariants: { size: "md", spin: false },
});

export type IconProps = {
  icon: LucideIcon;
  className?: string;
} & VariantProps<typeof iconVariants>;

/** Functional icon. Always decorative: the parent control owns the name. */
export function Icon({ icon: Glyph, size, spin, className }: IconProps) {
  return (
    <Glyph
      aria-hidden="true"
      focusable="false"
      className={cn(iconVariants({ size, spin }), className)}
    />
  );
}
