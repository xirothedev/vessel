import type { Paging } from "./types";

export interface Source {
  id: string;
  kind: string;
  rawLocator: string;
  canonicalLocator: string;
  crawlProfile?: string;
  metadata?: Record<string, unknown>;
  provenance?: string;
  libraryId?: string | null;
  enabled: boolean;
  createdAt: string;
}
export interface SourceList {
  requestId?: string;
  sources: Source[];
  paging?: Paging;
}
export interface SourceCreate {
  kind: string;
  rawLocator?: string;
  canonicalLocator?: string;
  crawlProfile?: string;
  metadata?: Record<string, unknown>;
  libraryId?: string | null;
  enabled?: boolean;
}
export interface SourceUpdate {
  rawLocator?: string;
  canonicalLocator?: string;
  crawlProfile?: string;
  metadata?: Record<string, unknown>;
  enabled?: boolean;
}
export interface SourceTest {
  ok: boolean;
  sourceId?: string;
  status?: string;
  durationMs?: number;
  message?: string;
  details?: { fetched: false; kind: string };
}
export interface QueueControl {
  state: "running" | "paused" | "draining";
  paused?: boolean;
  draining?: boolean;
  requestId?: string;
}
export interface ControlReason {
  reason: string;
}
export interface BulkCancel extends ControlReason {
  ids?: string[];
  all?: boolean;
}
export interface BulkCancelResult {
  cancelled: number;
  affected: number;
  queuedCancelled: number;
  runningRequested: number;
  jobIds?: string[];
  requestId?: string;
}
export interface JobRetry extends ControlReason {
  id: string;
}
export interface Diagnostics {
  requestId?: string;
  diagnostics: {
    ok: boolean;
    schema?: { version?: number; migrated?: boolean };
    queue?: Record<string, unknown>;
    workers?: Array<Record<string, unknown>>;
    backups?: Record<string, unknown>;
    sidecars?: Record<string, unknown>;
    recentErrors?: Array<Record<string, unknown>>;
    metrics?: Record<string, unknown>;
  };
}
export interface AuditEntry {
  id: string;
  action: string;
  actor?: string;
  target?: string;
  createdAt: string;
  details?: Record<string, unknown>;
}
export interface AuditList {
  requestId?: string;
  audit: AuditEntry[];
  paging?: Paging;
}
export interface AuditQuery {
  cursor?: string;
  limit?: number;
  action?: string;
  actor?: string;
  from?: string;
  to?: string;
}
export interface SourceListQuery {
  cursor?: string;
  limit?: number;
  kind?: string;
  enabled?: boolean;
}
export type Metrics = string;
