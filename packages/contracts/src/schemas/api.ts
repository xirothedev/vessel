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

const jobStatus = [
  "queued",
  "running",
  "paused",
  "draining",
  "done",
  "failed",
  "cancelled",
];
const job = obj(
  {
    id: str(),
    kind: str(),
    status: { type: "string", enum: jobStatus },
    coalesced: boolean(),
    sourceId: nullable(str()),
    libraryId: nullable(str()),
    attempts: integer({ minimum: 0 }),
    maxAttempts: integer({ minimum: 0 }),
    progressBp: integer({ minimum: 0, maximum: 10000 }),
    error: nullable(str()),
    createdAt: str(),
    updatedAt: str(),
    startedAt: nullable(str()),
    finishedAt: nullable(str()),
    metadata: freeObject("Free-form job metadata."),
  },
  ["id", "kind", "status"],
);

export const apiSchemas: Record<string, unknown> = {
  Health: obj(
    {
      ok: boolean(),
      service: str(),
      requestId: str(),
      version: str(),
      commit: str(),
    },
    ["ok", "service"],
  ),
  Ready: obj(
    {
      ok: boolean(),
      db: boolean(),
      migrations: boolean(),
      requestId: str(),
      schemaVersion: integer(),
      queue: boolean(),
      writable: boolean(),
      sidecars: freeObject("Sidecar readiness details."),
    },
    ["ok", "db", "migrations", "writable"],
  ),
  Usage: obj(
    {
      schemaVersion: { const: "1" },
      status: str(),
      requestId: str(),
      usage: obj(
        {
          creditsUsed: { type: "number" },
          creditsRemaining: nullable({ type: "number" }),
          tools: arr(ref("UsageTool")),
          periodStart: nullable(str()),
          periodEnd: nullable(str()),
        },
        ["creditsUsed", "tools"],
      ),
    },
    ["usage"],
  ),
  UsageTool: obj(
    {
      name: str(),
      calls: integer({ minimum: 0 }),
      creditsUsed: { type: "number" },
    },
    ["name"],
  ),
  CompositionResolveRequest: obj(
    {
      requested: arr(str()),
      manifests: arr(ref("ManifestInput")),
      lockfiles: arr(ref("LockfileInput")),
      workspace: str(),
      workspacePath: str(),
      workspace_path: str(),
      query: str(),
      ecosystem: str(),
      language: str(),
      include: arr(str()),
    },
    [],
    { additionalProperties: false },
  ),
  PlanPreviewRequest: obj(
    {
      target_ecosystem: str(),
      target_library: str(),
      from_version: nullable(str()),
      to_version: nullable(str()),
      targetEcosystem: str(),
      targetLibrary: str(),
      fromVersion: nullable(str()),
      toVersion: nullable(str()),
      libraryId: str(),
      evidence_refs: arr(str()),
      summary: str(),
      findings: arr(str()),
      warnings: arr(str()),
      unknowns: arr(str()),
      citations: arr(str()),
      workspace: str(),
      languages: arr(str()),
    },
    [],
    { additionalProperties: false },
  ),
  Job: job,
  JobList: obj(
    {
      requestId: str(),
      jobs: arr(ref("Job")),
      paging: ref("Paging"),
    },
    ["jobs"],
  ),
  JobCreate: obj(
    {
      kind: str({ enum: ["index", "ingest"] }),
      sourceId: str({ pattern: "^[1-9][0-9]*$" }),
      version: str({ minLength: 1, maxLength: 128 }),
      sourceKind: str({
        enum: ["registry", "local_dir", "openapi", "docs_site", "git"],
      }),
      libraryId: str(),
      locator: str(),
      crawlProfile: str({ enum: ["quick", "default"] }),
      metadata: freeObject("Free-form job request metadata."),
    },
    ["kind"],
    {
      additionalProperties: false,
      anyOf: [
        { required: ["sourceId"] },
        { required: ["sourceKind", "locator"] },
      ],
    },
  ),
  McpRequest: obj(
    {
      jsonrpc: { const: "2.0" },
      id: { anyOf: [{ type: "string" }, { type: "number" }, { type: "null" }] },
      method: str({ minLength: 1 }),
      params: freeObject("JSON-RPC params defined by MCP methods."),
    },
    ["jsonrpc", "method"],
  ),
  McpResponse: obj(
    {
      jsonrpc: { const: "2.0" },
      id: { anyOf: [{ type: "string" }, { type: "number" }, { type: "null" }] },
      result: freeObject("JSON-RPC result defined by MCP methods."),
      error: obj(
        {
          code: integer(),
          message: str(),
          data: freeObject("Optional JSON-RPC error data."),
        },
        ["code", "message"],
      ),
    },
    ["jsonrpc"],
  ),
  LibraryQuery: obj(
    {
      limit: integer({ minimum: 1, maximum: 200 }),
      version: str(),
      cursor: str(),
      include: str(),
      language: str(),
    },
    [],
    { additionalProperties: false },
  ),
  DependentsQuery: obj(
    {
      version: str(),
      cursor: str(),
      limit: integer({ minimum: 1, maximum: 200 }),
    },
    [],
    { additionalProperties: false },
  ),
  SearchQuery: obj(
    {
      q: str(),
      query: str(),
      library: str(),
      libraries: str(),
      ecosystem: str(),
      version: str(),
      language: str(),
      cursor: str(),
      include: str(),
      limit: integer({ minimum: 1, maximum: 200 }),
    },
    [],
    { additionalProperties: false },
  ),
  UpgradeGuideQuery: obj(
    {
      libraryId: str({ minLength: 1 }),
      fromVersion: str({ minLength: 1 }),
      toVersion: str(),
      page: integer({ minimum: 1 }),
      language: str(),
    },
    ["libraryId", "fromVersion"],
    { additionalProperties: false },
  ),
  JobListQuery: obj(
    {
      status: str(),
      cursor: str(),
      limit: integer({ minimum: 1, maximum: 200 }),
    },
    [],
    { additionalProperties: false },
  ),
};
