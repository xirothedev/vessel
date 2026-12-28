"use client";

import { useEffect, useState, type ElementType } from "react";
import { Icon } from "../icons/icon";
import { ICON } from "../icons/registry";
import { cn } from "../lib/cn";
import { IconButton } from "./icon-button";

export type CitationChipProps = {
  /** Stable citation ID. Copied verbatim by the copy button. */
  citationId: string;
  /** Visible text, for example a section title. Falls back to the ID. */
  label?: string;
  /** Exact snapshot/version/section/path target. */
  href?: string;
  linkComponent?: ElementType;
  /** When set, shows a copy button with this accessible name. */
  copyLabel?: string;
  /** Plain-text confirmation announced after copy. */
  copiedLabel?: string;
  className?: string;
};

export function CitationChip({
  citationId,
  label,
  href,
  linkComponent: LinkComponent = "a",
  copyLabel,
  copiedLabel,
  className,
}: CitationChipProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const body = (
    <>
      <Icon icon={ICON.citation} size="sm" />
      <span className="truncate font-mono text-xs">{label ?? citationId}</span>
    </>
  );
  const chip =
    "inline-flex min-w-0 items-center gap-1 px-2 py-0.5 text-citation";

  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center rounded-sm bg-citation-subtle forced-colors:border forced-colors:border-line",
        className,
      )}
    >
      {href ? (
        <LinkComponent
          href={href}
          className={cn(chip, "rounded-sm underline-offset-4 hover:underline")}
        >
          {body}
        </LinkComponent>
      ) : (
        <span className={chip}>{body}</span>
      )}
      {copyLabel ? (
        <IconButton
          icon={copied ? ICON.check : ICON.copy}
          label={copyLabel}
          size="sm"
          className="size-6 text-citation"
          onClick={() => {
            void navigator.clipboard
              ?.writeText(citationId)
              .then(() => setCopied(true));
          }}
        />
      ) : null}
      <span role="status" className="sr-only">
        {copied ? copiedLabel : ""}
      </span>
    </span>
  );
}
