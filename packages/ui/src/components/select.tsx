import type { ComponentProps } from "react";
import { Icon } from "../icons/icon";
import { ICON } from "../icons/registry";
import { resolveAriaInvalid } from "../lib/aria";
import { cn } from "../lib/cn";
import { fieldBase } from "../lib/field-styles";

export type SelectOption = { value: string; label: string; disabled?: boolean };

export type SelectProps = Omit<ComponentProps<"select">, "children"> & {
  options: readonly SelectOption[];
  /** Optional empty first option. Apps own the copy. */
  placeholder?: string;
  invalid?: boolean;
};

/** Native select: keyboard, mobile pickers, and forced colors work by default. */
export function Select({
  options,
  placeholder,
  invalid,
  className,
  ...props
}: SelectProps) {
  return (
    <span className="relative block">
      <select
        className={cn(fieldBase, "h-9 appearance-none pr-9", className)}
        {...props}
        aria-invalid={resolveAriaInvalid(invalid, props["aria-invalid"])}
      >
        {placeholder === undefined ? null : (
          <option value="">{placeholder}</option>
        )}
        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </option>
        ))}
      </select>
      <Icon
        icon={ICON.chevronDown}
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-fg-muted"
      />
    </span>
  );
}
