import {
  arr,
  boolean,
  freeObject,
  integer,
  nullable,
  obj,
  ref,
  str,
} from "./helpers";

const reason = str({ minLength: 1, maxLength: 512, pattern: "\\S" });
const source = obj(
  {
    id: str(),
    kind: str(),
    rawLocator: str(),
    canonicalLocator: str(),
    crawlProfile: str(),
    metadata: freeObject("Free-form source metadata."),
    provenance: str(),
    libraryId: nullable(str()),
    enabled: boolean(),
    createdAt: str(),
  },
  ["id", "kind", "rawLocator", "canonicalLocator", "enabled", "createdAt"],
);

export const adminSchemas: Record<string, unknown> = {
  Source: source,
  SourceList: obj(
    {
      requestId: str(),
      sources: arr(ref("Source")),
      paging: ref("Paging"),
    },
    ["sources"],
  ),
  SourceCreate: obj(
    {
      kind: str({ minLength: 1 }),
      rawLocator: str(),
      canonicalLocator: str(),
      crawlProfile: str(),
      metadata: freeObject("Free-form source metadata."),
      libraryId: nullable(str()),
      enabled: boolean(),
    },
    ["kind"],
  ),
  SourceUpdate: obj(
    {
      rawLocator: str(),
      canonicalLocator: str(),
      crawlProfile: str(),
      metadata: freeObject("Free-form source metadata."),
      enabled: boolean(),
    },
    [],
    { minProperties: 1, additionalProperties: false },
  ),
  SourceTest: obj(
    {
      ok: boolean(),
      sourceId: str(),
      status: str(),
      durationMs: integer({ minimum: 0 }),
      message: str(),
      details: obj({ fetched: { const: false }, kind: str() }, [
        "fetched",
        "kind",
      ]),
    },
    ["ok"],
  ),
  ControlReason: obj({ reason }, ["reason"]),
  QueueControl: obj(
    {
      state: { type: "string", enum: ["running", "paused", "draining"] },
      paused: boolean(),
      draining: boolean(),
      requestId: str(),
    },
    ["state"],
  ),
  BulkCancel: obj(
    {
      ids: arr(str()),
      all: boolean(),
      reason,
    },
    ["reason"],
    {
      oneOf: [
        { required: ["ids"] },
        { required: ["all"], properties: { all: { const: true } } },
      ],
    },
  ),
  BulkCancelResult: obj(
    {
      affected: integer({ minimum: 0 }),
      queuedCancelled: integer({ minimum: 0 }),
      runningRequested: integer({ minimum: 0 }),
      cancelled: integer({ minimum: 0 }),
      jobIds: arr(str()),
      requestId: str(),
    },
    ["cancelled", "affected", "queuedCancelled", "runningRequested"],
  ),
  JobRetry: obj(
    {
      id: str({ minLength: 1 }),
      reason,
    },
    ["id", "reason"],
  ),
  Diagnostics: obj(
    {
      requestId: str(),
      diagnostics: obj(
        {
          ok: boolean(),
          schema: obj(
            {
              version: integer(),
              migrated: boolean(),
            },
            [],
          ),
          queue: freeObject("Queue depth and state summary."),
          workers: arr(freeObject("Worker lease/heartbeat data.")),
          backups: freeObject("Backup status summary."),
          sidecars: freeObject("Sidecar health summary."),
          recentErrors: arr(freeObject("Sanitized recent error entry.")),
          metrics: freeObject("Sanitized runtime metrics summary."),
        },
        ["ok"],
      ),
    },
    ["diagnostics"],
  ),
  AuditEntry: obj(
    {
      id: str(),
      action: str(),
      actor: str(),
      target: str(),
      createdAt: str(),
      details: freeObject("Free-form audit details."),
    },
    ["id", "action", "createdAt"],
  ),
  AuditList: obj(
    {
      requestId: str(),
      audit: arr(ref("AuditEntry")),
      paging: ref("Paging"),
    },
    ["audit"],
  ),
  AuditQuery: obj(
    {
      cursor: str(),
      limit: integer({ minimum: 1, maximum: 200 }),
      action: str(),
      actor: str(),
      from: str(),
      to: str(),
    },
    [],
    { additionalProperties: false },
  ),
  SourceListQuery: obj(
    {
      cursor: str(),
      limit: integer({ minimum: 1, maximum: 200 }),
      kind: str(),
      enabled: boolean(),
    },
    [],
    { additionalProperties: false },
  ),
  Metrics: {
    type: "string",
    description: "Prometheus/OpenMetrics text exposition.",
  },
};
