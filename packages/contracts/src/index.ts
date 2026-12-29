export const ANSWER_SCHEMA_VERSION = "1" as const;
export const ANSWER_SCHEMA_ID = "vessel.answer/v1" as const;
export const PLAN_SCHEMA_VERSION = 1 as const;
export const PLAN_SCHEMA_ID = "vessel.plan/v1" as const;
export const PLAN_PREVIEW_APPLY_AVAILABLE = false as const;
export const MAX_INLINE_FILE_BYTES = 262144;
export const MAX_INLINE_FILES = 64;
export const MAX_INLINE_TOKENS = 100000;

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
  "ok" | "not_found" | "ambiguous" | "preparing" | "error";

export const ERROR_CODES = {
  invalidId: "invalid_id",
  invalidCursor: "invalid_cursor",
  invalidManifest: "invalid_manifest",
  payloadTooLarge: "payload_too_large",
  unsupportedEcosystem: "unsupported_ecosystem",
  workspacePathDenied: "workspace_path_denied",
  notFound: "not_found",
  ambiguousLibrary: "ambiguous_library",
  versionNotFound: "version_not_found",
  sourceNotIndexed: "source_not_indexed",
  preparing: "preparing",
  sourceNotSearchable: "source_not_searchable",
  codeSearchUnavailable: "code_search_unavailable",
  toolDisabled: "tool_disabled",
  unauthorized: "unauthorized",
  forbidden: "forbidden",
  conflict: "conflict",
  rateLimited: "rate_limited",
  internal: "internal",
} as const;
export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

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
  libraryId: string;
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

export interface ManifestInput {
  path: string;
  ecosystem: string;
  content: string;
}
export interface LockfileInput {
  path: string;
  ecosystem: string;
  content: string;
}
export interface ResolvedPackage {
  package: string;
  canonicalId: string;
  ecosystem: string;
  declaredSpecifier: string;
  resolvedVersion: string | null;
  lockfileResolved: boolean;
  confidenceBp: number;
  documentationSnapshot: string | null;
  citations: string[];
}
export interface CompositionEdge {
  fromPackage: string;
  toPackage: string;
  ecosystem: string;
  rawSpecifier: string;
  resolvedVersion: string | null;
  dependencyKind: DependencyKind;
  sourcePath: string;
  sourceLine: number | null;
  confidenceBp: number;
}
export interface SourcedConstraint {
  libraryId: string;
  targetPackage: string;
  targetEcosystem: string;
  targetRange: string;
  constraintKind: string;
  rawRequirement: string;
  evaluation: ConstraintEval;
  citation: string;
  source: string;
}
export interface CompositionConflict {
  left: string;
  right: string;
  reason: string;
  citation: string;
}
export interface CompositionRecipeStep {
  ordinal: number;
  title: string;
  body: string;
  citation: string;
}
export interface CompositionRecipe {
  recipeKey: string;
  recipeVersion: number;
  title: string;
  description: string;
  libraries: string[];
  steps: CompositionRecipeStep[];
  confidenceBp: number;
  citations: string[];
}
export interface CompositionResult {
  requested: string[];
  resolved: ResolvedPackage[];
  documentationSnapshots: string[];
  edges: CompositionEdge[];
  constraints: SourcedConstraint[];
  conflicts: CompositionConflict[];
  verdict: Verdict;
  recipes: CompositionRecipe[];
  confidenceBp: number;
  warnings: string[];
  citations: string[];
}
export interface PlanUpgradePreview {
  targetEcosystem: string;
  targetLibrary: string;
  fromVersion: string | null;
  toVersion: string | null;
  evidenceRefs: string[];
  summary: string;
  findings: string[];
  warnings: string[];
  unknowns: string[];
  nextSteps: string[];
  citations: string[];
  applyAvailable: false;
}

export interface VesselAnswer {
  schemaVersion: "1";
  schemaId: "vessel.answer/v1";
  status: OutcomeStatus;
  requestId: string;
  libraryId?: string | null;
  version?: string | null;
  docs?: DocsSection | null;
  composition?: CompositionResult | null;
  upgrades?: {
    preview: PlanUpgradePreview | null;
    guide?: Record<string, unknown> | null;
  } | null;
  code?: CodeSection | null;
  citations: Citation[];
  warnings: WarningItem[];
  nextSteps: NextStep[];
  paging?: Paging | null;
  error?: ErrorEnvelope | null;
}
export interface DependentsResult {
  libraryId: string;
  version: string | null;
  dependents: Array<{
    libraryId: string;
    version: string | null;
    relationKind: string;
    specifier: string | null;
    citation: string;
  }>;
  paging: Paging;
}
export interface ReleaseEntry {
  libraryId: string;
  version: string;
  category: string;
  title: string;
  body: string;
  publishedAt: string | null;
  sourceUrl: string;
  documentId: number | null;
  provenance: string;
  extractorVersion: number;
  codeFences: string[];
  apiNames: string[];
  links: string[];
  citations: string[];
  confidenceBp: number;
}
export interface ChangeEvent {
  releaseEntryId: number | null;
  libraryId: string;
  fromVersion: string | null;
  toVersion: string;
  changeKind: string;
  breaking: TriState;
  breakingBasis: string;
  summary: string;
  evidence: string;
  replacement: string | null;
  migrationText: string | null;
  codeExamples: string[];
  recipeRefs: string[];
  citation: string;
  confidenceBp: number;
}
export interface CompatibilityConstraint {
  libraryId: string;
  versionRange: string;
  targetPackage: string;
  targetEcosystem: string;
  targetRange: string;
  constraintKind: string;
  provenance: string;
  citation: string;
  evaluation: string;
}
export interface WorkspaceComposition {
  tenantScope: string;
  workspaceFingerprint: string;
  manifestPaths: string[];
  lockfilePaths: string[];
  dependencyEdges: number;
  canonicalIds: string[];
  resolvedVersions: string[];
  constraints: string[];
  verdict: string;
  confidenceBp: number;
  warnings: string[];
  citations: string[];
}
export interface UpgradePlan {
  planId: string;
  schemaVersion: number;
  schemaId: string;
  targetEcosystem: string;
  targetLibrary: string;
  fromVersion: string | null;
  toVersion: string | null;
  workspaceFingerprint: string | null;
  evidenceRefs: string[];
  analysisSummary: string;
  findings: string[];
  breakingNotes: string[];
  deprecationNotes: string[];
  behaviorNotes: string[];
  migrationGuidance: string[];
  manualItems: string[];
  prerequisites: string[];
  steps: string[];
  affectedPaths: string[];
  safetyPreconditions: string[];
  verificationExpectations: string[];
  rollbackGuidance: string[];
  warnings: string[];
  unknowns: string[];
  confidenceBp: number;
  modelProvider: string | null;
  modelName: string | null;
  promptVersion: string | null;
  outputSchemaVersion: string | null;
  analysisRunId: string | null;
  citations: string[];
}

export const DIRECT_TOOLS = [
  "resolve-library-id",
  "query-docs",
  "search",
  "get-dependents",
  "resolve-composition",
  "get-upgrade-guide",
  "plan-upgrade",
  "grep-code",
  "glob-code",
  "read-code",
  "find-symbol",
  "diff-code",
] as const;
export type DirectTool = (typeof DIRECT_TOOLS)[number];

export const CODE_MODE_META_TOOLS = ["docs", "search", "execute"] as const;
export const CORE_TOOLS = ["resolve-library-id", "query-docs"] as const;
export const DEFAULT_TOOLS = [
  "search",
  "get-dependents",
  "resolve-composition",
  "get-upgrade-guide",
  "plan-upgrade",
] as const;
export const SOURCE_TOOLS = [
  "grep-code",
  "glob-code",
  "read-code",
  "find-symbol",
  "diff-code",
] as const;

export const VESSEL_METHODS: Record<string, DirectTool> = {
  "vessel.resolveLibraryId": "resolve-library-id",
  "vessel.queryDocs": "query-docs",
  "vessel.search": "search",
  "vessel.getDependents": "get-dependents",
  "vessel.resolveComposition": "resolve-composition",
  "vessel.getUpgradeGuide": "get-upgrade-guide",
  "vessel.planUpgrade": "plan-upgrade",
  "vessel.grepCode": "grep-code",
  "vessel.globCode": "glob-code",
  "vessel.readCode": "read-code",
  "vessel.findSymbol": "find-symbol",
  "vessel.diffCode": "diff-code",
};

export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";
export interface PathSpec {
  method: HttpMethod;
  auth: "none" | "session" | "bearer" | "session_or_bearer" | "admin";
  request?: string;
  response?: string;
}
export const OPENAPI_INFO = {
  title: "Vessel API",
  version: "1.0.0",
  description:
    "Agent-first Vessel API. Plan-only: no apply endpoints. MCP is read-only.",
} as const;
export const OPENAPI_PATHS: Record<
  string,
  Partial<Record<HttpMethod, PathSpec>>
> = {
  "/api/healthz": { get: { method: "get", auth: "none", response: "Health" } },
  "/api/readyz": { get: { method: "get", auth: "none", response: "Ready" } },
  "/api/auth/session": {
    get: { method: "get", auth: "session", response: "Session" },
    post: {
      method: "post",
      auth: "none",
      request: "SessionCreate",
      response: "Session",
    },
    delete: { method: "delete", auth: "session", response: "Session" },
  },
  "/api/auth/csrf": {
    get: { method: "get", auth: "session", response: "Csrf" },
  },
  "/api/credentials": {
    get: {
      method: "get",
      auth: "session_or_bearer",
      response: "CredentialList",
    },
    post: {
      method: "post",
      auth: "session_or_bearer",
      request: "CredentialCreate",
      response: "CredentialCreatedOnce",
    },
  },
  "/api/credentials/{id}": {
    get: { method: "get", auth: "session_or_bearer", response: "Credential" },
    delete: {
      method: "delete",
      auth: "session_or_bearer",
      response: "CredentialRevoked",
    },
  },
  "/api/credentials/{id}/config": {
    get: {
      method: "get",
      auth: "session_or_bearer",
      response: "CredentialConfig",
    },
    put: {
      method: "put",
      auth: "session_or_bearer",
      request: "CredentialConfig",
      response: "CredentialConfig",
    },
  },
  "/api/libraries/{canonicalId}": {
    get: { method: "get", auth: "session_or_bearer", response: "VesselAnswer" },
  },
  "/api/libraries/{canonicalId}/dependents": {
    get: { method: "get", auth: "session_or_bearer", response: "VesselAnswer" },
  },
  "/api/search": {
    get: { method: "get", auth: "session_or_bearer", response: "VesselAnswer" },
  },
  "/api/composition/resolve": {
    post: {
      method: "post",
      auth: "session_or_bearer",
      request: "CompositionResolveRequest",
      response: "VesselAnswer",
    },
  },
  "/api/upgrade/guide": {
    get: { method: "get", auth: "session_or_bearer", response: "VesselAnswer" },
  },
  "/api/upgrade/plan-preview": {
    post: {
      method: "post",
      auth: "session_or_bearer",
      request: "PlanPreviewRequest",
      response: "VesselAnswer",
    },
  },
  "/api/jobs": {
    get: { method: "get", auth: "session_or_bearer", response: "JobList" },
    post: {
      method: "post",
      auth: "session_or_bearer",
      request: "JobCreate",
      response: "Job",
    },
  },
  "/api/jobs/{id}": {
    get: { method: "get", auth: "session_or_bearer", response: "Job" },
  },
  "/api/usage": {
    get: { method: "get", auth: "session_or_bearer", response: "Usage" },
  },
  "/api/admin/sources": {
    get: { method: "get", auth: "admin", response: "SourceList" },
    post: {
      method: "post",
      auth: "admin",
      request: "SourceCreate",
      response: "Source",
    },
  },
  "/api/admin/sources/{id}": {
    get: { method: "get", auth: "admin", response: "Source" },
    put: {
      method: "put",
      auth: "admin",
      request: "SourceUpdate",
      response: "Source",
    },
  },
  "/api/admin/sources/{id}/test": {
    post: { method: "post", auth: "admin", response: "SourceTest" },
  },
  "/api/admin/sources/{id}/enable": {
    post: { method: "post", auth: "admin", response: "Source" },
  },
  "/api/admin/sources/{id}/disable": {
    post: { method: "post", auth: "admin", response: "Source" },
  },
  "/api/admin/jobs": {
    get: { method: "get", auth: "admin", response: "JobList" },
  },
  "/api/admin/jobs/pause": {
    post: { method: "post", auth: "admin", response: "QueueControl" },
  },
  "/api/admin/jobs/resume": {
    post: { method: "post", auth: "admin", response: "QueueControl" },
  },
  "/api/admin/jobs/drain": {
    post: { method: "post", auth: "admin", response: "QueueControl" },
  },
  "/api/admin/jobs/cancel": {
    post: {
      method: "post",
      auth: "admin",
      request: "BulkCancel",
      response: "BulkCancelResult",
    },
  },
  "/api/admin/jobs/retry": {
    post: {
      method: "post",
      auth: "admin",
      request: "JobRetry",
      response: "Job",
    },
  },
  "/api/admin/diagnostics": {
    get: { method: "get", auth: "admin", response: "Diagnostics" },
  },
  "/api/admin/audit": {
    get: { method: "get", auth: "admin", response: "AuditList" },
  },
  "/api/admin/settings": {
    get: { method: "get", auth: "admin", response: "Settings" },
    put: {
      method: "put",
      auth: "admin",
      request: "Settings",
      response: "Settings",
    },
  },
  "/mcp": { post: { method: "post", auth: "bearer", response: "McpResponse" } },
};

export const CLI_EXIT_CODES = {
  ok: 0,
  internal: 1,
  usage: 2,
  notFound: 3,
  denied: 4,
  conflict: 5,
  unavailable: 6,
} as const;

export const MCP_CODE_MODE_LIMITS = {
  wallMs: 2000,
  cpuMs: 1000,
  memoryMb: 64,
  outputBytes: 65536,
  maxCalls: 64,
} as const;

export function isCoreTool(name: string): boolean {
  return (CORE_TOOLS as readonly string[]).includes(name);
}
export function isSourceTool(name: string): boolean {
  return (SOURCE_TOOLS as readonly string[]).includes(name);
}
export function isDefaultTool(name: string): boolean {
  return (DEFAULT_TOOLS as readonly string[]).includes(name);
}
export function sourcePackEnabled(
  allowlist: string[],
  experimental: string[],
  allExperimental: boolean,
): boolean {
  if (allExperimental) return true;
  if (
    experimental.includes("source-code") ||
    experimental.includes("code-tools")
  )
    return true;
  return allowlist.some((t) => isSourceTool(t));
}
export function toolAllowed(
  name: string,
  allowlist: string[],
  experimental: string[],
  allExperimental: boolean,
): boolean {
  if (isCoreTool(name)) return true;
  const listed = allowlist.includes(name);
  if (name === "diff-code") {
    return (
      listed ||
      experimental.includes("diff-code") ||
      allExperimental ||
      sourcePackEnabled(allowlist, experimental, false)
    );
  }
  if (isSourceTool(name)) {
    return (
      listed ||
      experimental.includes(name) ||
      allExperimental ||
      experimental.includes("source-code") ||
      experimental.includes("code-tools")
    );
  }
  if (allowlist.length === 0) return isDefaultTool(name);
  return listed;
}

export function answerEnvelope(
  partial: Partial<VesselAnswer> & Pick<VesselAnswer, "status" | "requestId">,
): VesselAnswer {
  return {
    schemaVersion: ANSWER_SCHEMA_VERSION,
    schemaId: ANSWER_SCHEMA_ID,
    citations: [],
    warnings: [],
    nextSteps: [],
    ...partial,
  };
}
