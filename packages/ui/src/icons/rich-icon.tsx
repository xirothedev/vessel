import {
  BookOpenTextIcon,
  FileMagnifyingGlassIcon,
  GitBranchIcon,
  MagnifyingGlassIcon,
  PackageIcon,
  PlugsConnectedIcon,
  ShieldWarningIcon,
  TrayIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react/ssr";
import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/cn";

/** Decorative duotone icons for hero, empty-state, and illustration moments. */
export const RICH_ICON = {
  empty: TrayIcon,
  search: MagnifyingGlassIcon,
  library: BookOpenTextIcon,
  composition: PackageIcon,
  upgrade: GitBranchIcon,
  connect: PlugsConnectedIcon,
  notFound: FileMagnifyingGlassIcon,
  error: WarningCircleIcon,
  denied: ShieldWarningIcon,
} as const satisfies Record<string, PhosphorIcon>;

export type RichIconConcept = keyof typeof RICH_ICON;

const richIconVariants = cva("shrink-0 text-accent", {
  variants: { size: { md: "size-8", lg: "size-12", xl: "size-16" } },
  defaultVariants: { size: "lg" },
});

export type RichIconProps = {
  icon: PhosphorIcon;
  className?: string;
} & VariantProps<typeof richIconVariants>;

export function RichIcon({ icon: Glyph, size, className }: RichIconProps) {
  return (
    <Glyph
      weight="duotone"
      aria-hidden="true"
      focusable="false"
      className={cn(richIconVariants({ size }), className)}
    />
  );
}
