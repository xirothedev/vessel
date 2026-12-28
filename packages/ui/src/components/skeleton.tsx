import type { ComponentProps } from "react";
import { cn } from "../lib/cn";

/** Decorative placeholder. Pair a group with a plain-text `role="status"` label. */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-skeleton rounded-md bg-raised motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}
