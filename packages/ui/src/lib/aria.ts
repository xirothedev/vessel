import type { AriaAttributes } from "react";

/**
 * Resolves the `aria-invalid` attribute from an `invalid` flag and a raw
 * `aria-invalid` prop. The string "false" stays unset instead of turning truthy.
 */
export function resolveAriaInvalid(
  invalid: boolean | undefined,
  ariaInvalid: AriaAttributes["aria-invalid"],
): AriaAttributes["aria-invalid"] {
  if (invalid) return true;
  if (
    ariaInvalid === undefined ||
    ariaInvalid === false ||
    ariaInvalid === "false"
  )
    return undefined;
  return ariaInvalid;
}
