"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ICON } from "../icons/registry";
import { cn } from "../lib/cn";
import { IconButton } from "./icon-button";

export type CodeBlockProps = {
  code: string;
  /** Visible file name or language tag. */
  title?: string;
  /** Pre-highlighted nodes using `text-syntax-*` utilities. Defaults to `code`. */
  children?: ReactNode;
  copyLabel: string;
  copiedLabel: string;
  className?: string;
};

export function CodeBlock({
  code,
  title,
  children,
  copyLabel,
  copiedLabel,
  className,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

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
          onClick={() => {
            void navigator.clipboard
              ?.writeText(code)
              .then(() => setCopied(true));
          }}
        />
      </figcaption>
      <pre
        tabIndex={0}
        className="overflow-x-auto p-3 font-mono text-sm leading-relaxed text-syntax-punctuation"
      >
        <code>{children ?? code}</code>
      </pre>
      <span role="status" className="sr-only">
        {copied ? copiedLabel : ""}
      </span>
    </figure>
  );
}
