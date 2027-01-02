import type { ConstraintEval, DependencyKind, Verdict } from "./types";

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
  lockPath?: string | null;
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
