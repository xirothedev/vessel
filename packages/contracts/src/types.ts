import type { ErrorCode } from "./constants";

export type Ecosystem = "npm" | "bun" | "pnpm" | "yarn";
export type DependencyKind =
  | "dependency"
  | "dev"
  | "optional"
  | "peer"
  | "workspace"
  | "override"
  | "runtime";
export type ConstraintEval = "satisfied" | "unsatisfied" | "unknown";
export type Verdict =
  "compatible" | "needs_migration" | "incompatible" | "unknown";
export type TriState = "yes" | "no" | "unknown";
export type VersionMatch = "exact" | "closest" | "latest" | "none";
export type OutcomeStatus =
  | "ok"
  | "not_found"
  | "ambiguous"
  | "preparing"
  | "partial"
  | "ambiguous_library"
  | "version_not_found"
  | "source_not_indexed"
  | "error";

export interface ErrorEnvelope {
  code: ErrorCode;
  message: string;
  actionable: string;
  details?: Record<string, unknown>;
}
export interface Citation {
  id: string;
  libraryId?: string;
  version?: string;
  snapshotId?: string;
  path?: string;
  line?: number;
  url?: string;
  note?: string;
}
export interface WarningItem {
  code: string;
  message: string;
  detail?: string;
}
export interface NextStep {
  kind: "cli" | "api" | "web" | "doc";
  label: string;
  value: string;
}
export interface Paging {
  cursor: string | null;
  nextCursor: string | null;
  truncated: boolean;
  limit: number;
}
export interface DocsSection {
  libraryId: string | null;
  requestedVersion: string | null;
  servedVersion: string | null;
  versionMatch: VersionMatch;
  snippets: Array<{
    title: string;
    body: string;
    citation: string;
    path?: string;
  }>;
}
export interface CodeSection {
  repo: string;
  version: string | null;
  commit: string | null;
  snapshotId: string | null;
  versionMatch: VersionMatch;
  entries: Array<Record<string, unknown>>;
  paging: Paging;
}
