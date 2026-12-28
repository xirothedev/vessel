import type { ElementType, ReactNode } from "react";
import { Icon } from "../icons/icon";
import { ICON } from "../icons/registry";
import { cn } from "../lib/cn";
import { buttonVariants } from "./button";

/** Page numbers with `null` marking a gap. Pure and unit-testable. */
export function getPageWindow(
  page: number,
  pageCount: number,
): (number | null)[] {
  const wanted = new Set([1, pageCount, page - 1, page, page + 1]);
  const pages = [...wanted]
    .filter((p) => p >= 1 && p <= pageCount)
    .sort((a, b) => a - b);
  return pages.flatMap((p, index) => {
    const previous = pages[index - 1];
    return previous !== undefined && p - previous > 1 ? [null, p] : [p];
  });
}

export type PaginationProps = {
  page: number;
  pageCount: number;
  /** Accessible name for the nav landmark. */
  label: string;
  previousLabel: string;
  nextLabel: string;
  /** Builds a link target. When set, items render as links; else as buttons. */
  getHref?: (page: number) => string;
  /** Link component such as `next/link`. Defaults to `a`. */
  linkComponent?: ElementType;
  onPageChange?: (page: number) => void;
  /** Formats the accessible name of a page item, for example "Page 2". */
  pageLabel: (page: number) => string;
  className?: string;
};

export function Pagination({
  page,
  pageCount,
  label,
  previousLabel,
  nextLabel,
  getHref,
  linkComponent: LinkComponent = "a",
  onPageChange,
  pageLabel,
  className,
}: PaginationProps) {
  const item = (
    target: number,
    content: ReactNode,
    name: string,
    current = false,
  ) => {
    const disabled = target < 1 || target > pageCount;
    const cls = cn(
      buttonVariants({ variant: current ? "primary" : "ghost", size: "sm" }),
      "min-w-8",
      disabled && "pointer-events-none opacity-50",
    );
    const common = {
      "aria-label": name,
      "aria-current": current ? ("page" as const) : undefined,
      className: cls,
    };
    if (getHref && !disabled) {
      return (
        <LinkComponent href={getHref(target)} {...common}>
          {content}
        </LinkComponent>
      );
    }
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => onPageChange?.(target)}
        {...common}
      >
        {content}
      </button>
    );
  };

  return (
    <nav
      aria-label={label}
      className={cn("flex items-center gap-1", className)}
    >
      <ul className="flex flex-wrap items-center gap-1">
        <li>
          {item(page - 1, <Icon icon={ICON.chevronLeft} />, previousLabel)}
        </li>
        {getPageWindow(page, pageCount).map((p, index) => (
          <li key={p ?? `gap-${index}`}>
            {p === null ? (
              <span aria-hidden="true" className="px-1 text-fg-muted">
                <Icon icon={ICON.more} />
              </span>
            ) : (
              item(p, p, pageLabel(p), p === page)
            )}
          </li>
        ))}
        <li>{item(page + 1, <Icon icon={ICON.chevronRight} />, nextLabel)}</li>
      </ul>
    </nav>
  );
}
