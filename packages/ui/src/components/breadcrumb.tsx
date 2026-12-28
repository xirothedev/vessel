import { Fragment, type ElementType } from "react";
import { Icon } from "../icons/icon";
import { ICON } from "../icons/registry";
import { cn } from "../lib/cn";

export type BreadcrumbItem = { label: string; href?: string };

export type BreadcrumbProps = {
  items: readonly BreadcrumbItem[];
  /** Accessible name for the nav landmark. */
  label: string;
  /** Link component such as `next/link`. Defaults to `a`. */
  linkComponent?: ElementType;
  className?: string;
};

export function Breadcrumb({
  items,
  label,
  linkComponent: LinkComponent = "a",
  className,
}: BreadcrumbProps) {
  return (
    <nav aria-label={label} className={className}>
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-fg-secondary">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <Fragment key={`${item.label}-${index}`}>
              <li className="flex items-center">
                {item.href && !last ? (
                  <LinkComponent
                    href={item.href}
                    className="rounded-sm underline-offset-4 hover:text-fg hover:underline"
                  >
                    {item.label}
                  </LinkComponent>
                ) : (
                  <span
                    aria-current={last ? "page" : undefined}
                    className={cn(last && "font-medium text-fg")}
                  >
                    {item.label}
                  </span>
                )}
              </li>
              {last ? null : (
                <li
                  aria-hidden="true"
                  className="flex items-center text-fg-muted"
                >
                  <Icon icon={ICON.chevronRight} size="sm" />
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
