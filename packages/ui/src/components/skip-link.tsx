import { cn } from "../lib/cn";

export type SkipLinkProps = {
  /** Visible text when focused. Apps own the copy. */
  label: string;
  /** Fragment target, for example `#main-content`. */
  href: string;
  className?: string;
};

/** First focusable element on a page. Hidden until it receives keyboard focus. */
export function SkipLink({ label, href, className }: SkipLinkProps) {
  return (
    <a
      href={href}
      className={cn(
        "sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-70 focus:rounded-md",
        "focus:border focus:border-line-strong focus:bg-overlay focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-fg focus:shadow-popover",
        className,
      )}
    >
      {label}
    </a>
  );
}
