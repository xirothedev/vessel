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

export const ERROR_CODES = {
  invalidManifest: "invalid_manifest",
  payloadTooLarge: "payload_too_large",
  unsupportedEcosystem: "unsupported_ecosystem",
  workspacePathDenied: "workspace_path_denied",
} as const;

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
