import type { ComponentProps } from "react";
import { cn } from "../lib/cn";
import { fieldBase } from "../lib/field-styles";

export type InputProps = ComponentProps<"input"> & { invalid?: boolean };

export function Input({
  className,
  invalid,
  type = "text",
  ...props
}: InputProps) {
  return (
    <input
      type={type}
      aria-invalid={invalid || props["aria-invalid"] || undefined}
      className={cn(fieldBase, "h-9", className)}
      {...props}
    />
  );
}
