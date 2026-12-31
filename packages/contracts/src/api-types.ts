import type { LockfileInput, ManifestInput } from "./composition";
import type { Paging } from "./types";

export interface Health {
  ok: boolean;
  service: string;
  requestId?: string;
  version?: string;
  commit?: string;
}
export interface Ready {
  ok: boolean;
  db: boolean;
  migrations: boolean;
  requestId?: string;
  schemaVersion?: number;
  queue?: boolean;
  writable: boolean;
  sidecars?: Record<string, unknown>;
}
export interface UsageTool {
  name: string;
  calls?: number;
  creditsUsed?: number;
}
export interface Usage {
  schemaVersion?: "1";
  status?: string;
  requestId?: string;
  usage: {
    creditsUsed: number;
    creditsRemaining?: number | null;
    tools: UsageTool[];
    periodStart?: string | null;
    periodEnd?: string | null;
  };
}
export interface CompositionResolveRequest {
  requested?: string[];
  manifests?: ManifestInput[];
  lockfiles?: LockfileInput[];
  workspace?: string;
  workspacePath?: string;
  workspace_path?: string;
  query?: string;
  ecosystem?: string;
  language?: string;
  include?: string[];
}
export interface PlanPreviewRequest {
  target_ecosystem?: string;
  target_library?: string;
  from_version?: string | null;
  to_version?: string | null;
  targetEcosystem?: string;
  targetLibrary?: string;
  fromVersion?: string | null;
  toVersion?: string | null;
  libraryId?: string;
  evidence_refs?: string[];
  summary?: string;
  findings?: string[];
  warnings?: string[];
  unknowns?: string[];
  citations?: string[];
  workspace?: string;
  languages?: string[];
}
export type JobStatus =
  | "queued"
  | "running"
  | "partial"
  | "superseded"
  | "done"
  | "failed"
  | "cancelled";
export interface Job {
  retryOf?: string | null;
  coalesced?: boolean;
  id: string;
  kind: string;
  status: JobStatus;
  sourceId?: string | null;
  libraryId?: string | null;
  attempts?: number;
  maxAttempts?: number;
  progressBp?: number;
  error?: string | null;
  createdAt?: string;
  updatedAt?: string;
  startedAt?: string | null;
  finishedAt?: string | null;
  metadata?: Record<string, unknown>;
}
export interface JobList {
  requestId?: string;
  jobs: Job[];
  paging?: Paging;
}
type JobSourceKind = "registry" | "local_dir" | "docs_site" | "git" | "openapi";
export type JobCreate = (
  | { sourceId: string; sourceKind?: JobSourceKind; locator?: string }
  | { sourceId?: string; sourceKind: JobSourceKind; locator: string }
) & {
  version?: string;
  kind: "ingest" | "index";
  libraryId?: string;
  crawlProfile?: "default" | "quick";
  metadata?: Record<string, unknown>;
};
export interface McpRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}
export interface McpResponse {
  jsonrpc: "2.0";
  id?: string | number | null;
  result?: Record<string, unknown>;
  error?: { code: number; message: string; data?: unknown };
}
export interface LibraryQuery {
  limit?: number;
  version?: string;
  cursor?: string;
  include?: string;
  language?: string;
}
export interface DependentsQuery {
  version?: string;
  cursor?: string;
  limit?: number;
}
export interface SearchQuery {
  q?: string;
  query?: string;
  library?: string;
  libraries?: string;
  pathGlob?: string;
  ecosystem?: string;
  version?: string;
  language?: string;
  cursor?: string;
  include?: string;
  limit?: number;
}
export interface UpgradeGuideQuery {
  libraryId: string;
  fromVersion: string;
  toVersion?: string;
  page?: number;
  language?: string;
}
export interface JobListQuery {
  status?: string;
  cursor?: string;
  limit?: number;
}
