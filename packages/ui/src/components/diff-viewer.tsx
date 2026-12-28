import { cva } from "class-variance-authority";
import { cn } from "../lib/cn";

export type DiffLineKind = "add" | "remove" | "context" | "hunk";
export type DiffLine = { kind: DiffLineKind; text: string };

/** Parses unified diff text for read-only display. Never applies a diff. */
export function parseUnifiedDiff(diff: string): DiffLine[] {
  return diff
    .split("\n")
    .filter((line) => !line.startsWith("--- ") && !line.startsWith("+++ "))
    .map((line): DiffLine => {
      if (line.startsWith("@@")) return { kind: "hunk", text: line };
      if (line.startsWith("+")) return { kind: "add", text: line.slice(1) };
      if (line.startsWith("-")) return { kind: "remove", text: line.slice(1) };
      return {
        kind: "context",
        text: line.startsWith(" ") ? line.slice(1) : line,
      };
    });
}

const lineVariants = cva("flex gap-3 px-3", {
  variants: {
    kind: {
      add: "bg-success-subtle text-fg",
      remove: "bg-danger-subtle text-fg",
      context: "text-fg-secondary",
      hunk: "bg-info-subtle text-info",
    },
  },
});

const MARK = { add: "+", remove: "-", context: " ", hunk: "" } as const;

export type DiffViewerProps = {
  diff: string;
  /** Accessible name for the diff region. */
  label: string;
  /** Screen-reader words per line kind, so change is not color alone. */
  kindLabels: { add: string; remove: string };
  className?: string;
};

export function DiffViewer({
  diff,
  label,
  kindLabels,
  className,
}: DiffViewerProps) {
  const lines = parseUnifiedDiff(diff);
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={cn(
        "overflow-x-auto rounded-md border border-line font-mono text-xs leading-relaxed",
        className,
      )}
    >
      <ol className="min-w-max py-1">
        {lines.map((line, index) => (
          <li
            key={`${index}-${line.kind}`}
            className={lineVariants({ kind: line.kind })}
          >
            <span aria-hidden="true" className="w-3 shrink-0 select-none">
              {MARK[line.kind]}
            </span>
            {line.kind === "add" || line.kind === "remove" ? (
              <span className="sr-only">{kindLabels[line.kind]}</span>
            ) : null}
            <span className="whitespace-pre">{line.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
