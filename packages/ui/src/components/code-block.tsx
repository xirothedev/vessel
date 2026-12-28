"use client";

import type { ReactNode } from "react";
import { ICON } from "../icons/registry";
import { cn } from "../lib/cn";
import { useCopy } from "../lib/use-copy";
import { IconButton } from "./icon-button";

export type CodeBlockProps = {
  code: string;
  /** Visible file name or language tag. */
  title?: string;
  /** Pre-highlighted nodes using `text-syntax-*` utilities. Defaults to `code`. */
  children?: ReactNode;
  copyLabel: string;
  copiedLabel: string;
  /** Plain-text message announced when the clipboard is unavailable or denied. */
  copyFailedLabel?: string;
  className?: string;
};

export function CodeBlock({
  code,
  title,
  children,
  copyLabel,
  copiedLabel,
  copyFailedLabel,
  className,
}: CodeBlockProps) {
  const { status, copy } = useCopy();
  const copied = status === "copied";

  return (
    <figure
      className={cn(
        "overflow-hidden rounded-md border border-line bg-raised",
        className,
      )}
    >
      <figcaption className="flex items-center justify-between gap-2 border-b border-line px-3 py-1 text-xs text-fg-muted">
        <span className="truncate font-mono">{title ?? ""}</span>
        <IconButton
          icon={copied ? ICON.check : ICON.copy}
          label={copyLabel}
          size="sm"
          onClick={() => copy(code)}
        />
      </figcaption>
      <pre
        tabIndex={0}
        className="overflow-x-auto p-3 font-mono text-sm leading-relaxed text-syntax-punctuation"
      >
        <code>{children ?? code}</code>
      </pre>
      <span role="status" className="sr-only">
        {copied ? copiedLabel : status === "failed" ? copyFailedLabel : ""}
      </span>
    </figure>
  );
}
