import type { ComponentProps } from "react";
import { cn } from "../lib/cn";
import { fieldBase } from "../lib/field-styles";

export type TextareaProps = ComponentProps<"textarea"> & { invalid?: boolean };

export function Textarea({ className, invalid, ...props }: TextareaProps) {
  return (
    <textarea
      aria-invalid={invalid || props["aria-invalid"] || undefined}
      className={cn(fieldBase, "min-h-20 py-2", className)}
      {...props}
    />
  );
}
