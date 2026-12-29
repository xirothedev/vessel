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
export interface PlanFile extends UpgradePlan {
  createdAt: string;
  sha256: string;
  bodyMarkdown: string;
}
export interface AnalysisRun {
  runId: string;
  planId: string | null;
  kind: string;
  state: string;
  modelProvider: string | null;
  modelName: string | null;
  promptVersion: string | null;
  outputSchemaVersion: string | null;
  inputHash: string;
  warnings: string[];
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}
export interface CompositionRequest {
  requested: string[];
  manifests: ManifestInput[];
  lockfiles: LockfileInput[];
  hosted: boolean;
  allowedRoots: string[];
  workspacePath: string | null;
}
export interface PlanPreviewRequest {
  targetEcosystem: string;
  targetLibrary: string;
  fromVersion: string | null;
  toVersion: string | null;
  evidenceRefs: string[];
  summary: string;
  findings: string[];
  warnings: string[];
  unknowns: string[];
  citations: string[];
}

export type McpMode = "direct" | "code";
export type CredentialKind = "api_token" | "mcp_credential";
export interface CredentialConfig {
  mode?: McpMode;
  scopes: string[];
  toolAllowlist: string[];
  experimental: string[];
  allExperimental: boolean;
  tenantPolicyCaps: string[];
}
export interface CredentialRecord {
  id: string;
  kind: CredentialKind;
  label: string;
  prefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  config: CredentialConfig;
}
export interface CreateCredentialRequest {
  kind: CredentialKind;
  label: string;
  config: CredentialConfig;
}
export interface CreateCredentialResponse {
  credential: CredentialRecord;
  secretOnce: string;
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
export const CORE_TOOLS = ["resolve-library-id", "query-docs"] as const;
export const DEFAULT_ON_TOOLS = [
  "search",
  "get-dependents",
  "resolve-composition",
  "get-upgrade-guide",
  "plan-upgrade",
] as const;
export const SOURCE_CODE_TOOLS = [
  "grep-code",
  "glob-code",
  "read-code",
  "find-symbol",
  "diff-code",
] as const;
export const CODE_MODE_META_TOOLS = ["docs", "search", "execute"] as const;
export const VESSEL_METHODS = [
  "vessel.resolveLibraryId",
  "vessel.queryDocs",
  "vessel.search",
  "vessel.getDependents",
  "vessel.resolveComposition",
  "vessel.getUpgradeGuide",
  "vessel.planUpgrade",
  "vessel.grepCode",
  "vessel.globCode",
  "vessel.readCode",
  "vessel.findSymbol",
  "vessel.diffCode",
] as const;
export const CLI_EXIT = {
  ok: 0,
  usage: 2,
  notFound: 3,
  denied: 4,
  conflict: 5,
  unavailable: 6,
  internal: 1,
} as const;
export interface ApiErrorBody {
  error: ErrorEnvelope;
  requestId: string;
}

export function makeAnswer(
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
export function isCoreTool(name: string): boolean {
  return (CORE_TOOLS as readonly string[]).includes(name);
}
export function isSourceTool(name: string): boolean {
  return (SOURCE_CODE_TOOLS as readonly string[]).includes(name);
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
  return allowlist.some((t) =>
    (SOURCE_CODE_TOOLS as readonly string[]).includes(t),
  );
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
    // diff-code requires the source-code pack and enables/assumes it when switched on.
    return (
      listed ||
      experimental.includes("diff-code") ||
      allExperimental ||
      experimental.includes("source-code") ||
      experimental.includes("code-tools")
    );
  }
  if (isSourceTool(name))
    return (
      listed ||
      experimental.includes(name) ||
      experimental.includes("source-code") ||
      experimental.includes("code-tools") ||
      allExperimental
    );
  if (allowlist.length === 0)
    return (DEFAULT_ON_TOOLS as readonly string[]).includes(name);
  return listed;
}
export function effectiveTools(
  allowlist: string[],
  experimental: string[],
  allExperimental: boolean,
): string[] {
  return (DIRECT_TOOLS as readonly string[]).filter((t) =>
    toolAllowed(t, allowlist, experimental, allExperimental),
  );
}

export const OPENAPI_INFO = {
  title: "Vessel API",
  version: "1.0.0",
  description: "Agent-first Vessel API. Plan-only: no apply endpoints.",
} as const;
export const OPENAPI_PATHS = [
  "/api/healthz",
  "/api/readyz",
  "/api/auth/session",
  "/api/credentials",
  "/api/credentials/{id}",
  "/api/credentials/{id}/config",
  "/api/libraries/{canonicalId}",
  "/api/libraries/{canonicalId}/dependents",
  "/api/search",
  "/api/composition/resolve",
  "/api/upgrade/guide",
  "/api/upgrade/plan-preview",
  "/api/jobs",
  "/api/jobs/{id}",
  "/api/admin/sources",
  "/api/admin/jobs",
  "/api/admin/diagnostics",
  "/mcp",
] as const;
