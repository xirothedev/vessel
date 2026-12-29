/** Shared form-control styling. Invalid state shows after interaction. */
export const fieldBase =
  "w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-fg " +
  "placeholder:text-fg-muted transition-colors disabled:cursor-not-allowed disabled:opacity-50 " +
  "aria-invalid:border-danger user-invalid:border-danger pointer-coarse:min-h-touch";

/** Minimum touch target on coarse pointers (44px). */
export const touchTarget =
  "pointer-coarse:min-h-touch pointer-coarse:min-w-touch";
