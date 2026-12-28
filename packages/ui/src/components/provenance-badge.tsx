import { cva, type VariantProps } from "class-variance-authority";
import { Icon } from "../icons/icon";
import { ICON, type IconConcept } from "../icons/registry";
import { cn } from "../lib/cn";

const KIND_ICON = {
  snapshot: "snapshot",
  source: "sources",
  commit: "snapshot",
  verified: "provenance",
} as const satisfies Record<string, IconConcept>;

const provenanceVariants = cva(
  "inline-flex items-center gap-1.5 rounded-sm bg-provenance-subtle px-2 py-0.5 text-xs text-provenance forced-colors:border forced-colors:border-line",
);

export type ProvenanceKind = keyof typeof KIND_ICON;

export type ProvenanceBadgeProps = VariantProps<typeof provenanceVariants> & {
  kind: ProvenanceKind;
  /** Visible field name, for example "Snapshot". */
  label: string;
  /** Identifier, version, commit, or date shown in monospace. */
  value: string;
  className?: string;
};

export function ProvenanceBadge({
  kind,
  label,
  value,
  className,
}: ProvenanceBadgeProps) {
  return (
    <span className={cn(provenanceVariants(), className)}>
      <Icon icon={ICON[KIND_ICON[kind]]} size="sm" />
      <span className="font-medium">{label}</span>
      <span className="font-mono">{value}</span>
    </span>
  );
}
