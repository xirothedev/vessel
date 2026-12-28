import type { ComponentProps } from "react";
import { resolveAriaInvalid } from "../lib/aria";
import { cn } from "../lib/cn";
import { fieldBase } from "../lib/field-styles";

export type TextareaProps = ComponentProps<"textarea"> & { invalid?: boolean };

export function Textarea({ className, invalid, ...props }: TextareaProps) {
  return (
    <textarea
      className={cn(fieldBase, "min-h-20 py-2", className)}
      {...props}
      aria-invalid={resolveAriaInvalid(invalid, props["aria-invalid"])}
    />
  );
}
