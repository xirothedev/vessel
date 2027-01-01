import { ANSWER_SCHEMA_ID, ANSWER_SCHEMA_VERSION } from "./constants";
import type { CompositionResult, PlanUpgradePreview } from "./composition";
import type {
  Citation,
  CodeSection,
  DocsSection,
  ErrorEnvelope,
  NextStep,
  OutcomeStatus,
  VersionMatch,
  Paging,
  TriState,
  WarningItem,
} from "./types";

export interface VesselAnswer {
  schemaVersion: "1";
  schemaId: "vessel.answer/v1";
  status: OutcomeStatus;
  requestId: string;
  libraryId?: string | null;
  version?: string | null;
  aliases?: string[];
  candidates?: string[];
  availableVersions?: string[];
  suffixVersion?: string | null;
  requestedVersion?: string | null;
  servedVersion?: string | null;
  versionMatch?: VersionMatch;
  retryAfterSeconds?: number;
  docs?: DocsSection | null;
  composition?: CompositionResult | null;
  upgrades?: {
    preview: PlanUpgradePreview | null;
    guide?: UpgradeGuide | null;
  } | null;
  code?: CodeSection | null;
  dependents?: DependentsResult | null;
  credits?: {
    used: number;
    remaining?: number | null;
    breakdown?: Array<{ method: string; credits: number }>;
  } | null;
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
    resolvedVersion?: string | null;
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
export interface UpgradeGuide {
  libraryId: string;
  fromVersion: string | null;
  toVersion: string | null;
  changeEvents: Pick<
    ChangeEvent,
    | "libraryId"
    | "fromVersion"
    | "toVersion"
    | "changeKind"
    | "breaking"
    | "summary"
    | "evidence"
    | "citation"
  >[];
  warnings: string[];
  citations: string[];
  requirementsAndRecipes?: string[];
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
