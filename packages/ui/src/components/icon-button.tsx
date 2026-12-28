import type { ComponentProps } from "react";
import type { LucideIcon } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { Icon } from "../icons/icon";
import { cn } from "../lib/cn";
import { buttonVariants } from "./button";

const iconButtonSize = cva("p-0", {
  variants: { size: { sm: "size-8", md: "size-9", lg: "size-11" } },
  defaultVariants: { size: "md" },
});

export type IconButtonProps = Omit<
  ComponentProps<"button">,
  "aria-label" | "children"
> &
  VariantProps<typeof iconButtonSize> &
  Pick<VariantProps<typeof buttonVariants>, "variant"> & {
    icon: LucideIcon;
    /** Required accessible name. The icon itself is hidden from assistive tech. */
    label: string;
  };

export function IconButton({
  icon,
  label,
  variant = "ghost",
  size,
  className,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(
        buttonVariants({ variant, size: "md" }),
        iconButtonSize({ size }),
        className,
      )}
      {...props}
    >
      <Icon icon={icon} size={size === "lg" ? "lg" : "md"} />
    </button>
  );
}
