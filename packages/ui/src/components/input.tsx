import type { ComponentProps } from "react";
import { resolveAriaInvalid } from "../lib/aria";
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
      className={cn(fieldBase, "h-9", className)}
      {...props}
      aria-invalid={resolveAriaInvalid(invalid, props["aria-invalid"])}
    />
  );
}
