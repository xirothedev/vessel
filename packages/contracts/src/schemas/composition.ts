import { arr, boolean, integer, nullable, obj, ref, str } from "./helpers";

const manifestInput = obj(
  {
    path: str(),
    ecosystem: str(),
    content: str(),
  },
  ["path", "ecosystem", "content"],
);
const lockfileInput = obj(
  {
    path: str(),
    ecosystem: str(),
    content: str(),
  },
  ["path", "ecosystem", "content"],
);
const resolvedPackage = obj(
  {
    package: str(),
    canonicalId: str(),
    ecosystem: str(),
    declaredSpecifier: str(),
    resolvedVersion: nullable(str()),
    lockfileResolved: boolean(),
    confidenceBp: integer(),
    documentationSnapshot: nullable(str()),
    citations: arr(str()),
  },
  [
    "package",
    "canonicalId",
    "ecosystem",
    "declaredSpecifier",
    "resolvedVersion",
    "lockfileResolved",
    "confidenceBp",
    "documentationSnapshot",
    "citations",
  ],
);
const compositionEdge = obj(
  {
    fromPackage: str(),
    toPackage: str(),
    ecosystem: str(),
    rawSpecifier: str(),
    resolvedVersion: nullable(str()),
    dependencyKind: str({
      enum: [
        "dependency",
        "dev",
        "optional",
        "peer",
        "workspace",
        "override",
        "runtime",
      ],
    }),
    lockPath: nullable(str()),
    sourcePath: str(),
    sourceLine: nullable(integer()),
    confidenceBp: integer(),
  },
  [
    "fromPackage",
    "toPackage",
    "ecosystem",
    "rawSpecifier",
    "resolvedVersion",
    "dependencyKind",
    "sourcePath",
    "sourceLine",
    "confidenceBp",
  ],
);
const sourcedConstraint = obj(
  {
    libraryId: str(),
    targetPackage: str(),
    targetEcosystem: str(),
    targetRange: str(),
    constraintKind: str(),
    rawRequirement: str(),
    evaluation: str({ enum: ["satisfied", "unsatisfied", "unknown"] }),
    citation: str(),
    source: str(),
  },
  [
    "libraryId",
    "targetPackage",
    "targetEcosystem",
    "targetRange",
    "constraintKind",
    "rawRequirement",
    "evaluation",
    "citation",
    "source",
  ],
);
const compositionConflict = obj(
  {
    left: str(),
    right: str(),
    reason: str(),
    citation: str(),
  },
  ["left", "right", "reason", "citation"],
);
const compositionRecipeStep = obj(
  {
    ordinal: integer(),
    title: str(),
    body: str(),
    citation: str(),
  },
  ["ordinal", "title", "body", "citation"],
);
const compositionRecipe = obj(
  {
    recipeKey: str(),
    recipeVersion: integer(),
    title: str(),
    description: str(),
    libraries: arr(str()),
    steps: arr(ref("CompositionRecipeStep")),
    confidenceBp: integer(),
    citations: arr(str()),
  },
  [
    "recipeKey",
    "recipeVersion",
    "title",
    "description",
    "libraries",
    "steps",
    "confidenceBp",
    "citations",
  ],
);
const compositionResult = obj(
  {
    requested: arr(str()),
    resolved: arr(ref("ResolvedPackage")),
    documentationSnapshots: arr(str()),
    edges: arr(ref("CompositionEdge")),
    constraints: arr(ref("SourcedConstraint")),
    conflicts: arr(ref("CompositionConflict")),
    verdict: str({
      enum: ["compatible", "needs_migration", "incompatible", "unknown"],
    }),
    recipes: arr(ref("CompositionRecipe")),
    confidenceBp: integer(),
    warnings: arr(str()),
    citations: arr(str()),
  },
  [
    "requested",
    "resolved",
    "documentationSnapshots",
    "edges",
    "constraints",
    "conflicts",
    "verdict",
    "recipes",
    "confidenceBp",
    "warnings",
    "citations",
  ],
);
const planUpgradePreview = obj(
  {
    targetEcosystem: str(),
    targetLibrary: str(),
    fromVersion: nullable(str()),
    toVersion: nullable(str()),
    evidenceRefs: arr(str()),
    summary: str(),
    findings: arr(str()),
    warnings: arr(str()),
    unknowns: arr(str()),
    nextSteps: arr(str()),
    citations: arr(str()),
    applyAvailable: { const: false },
  },
  [
    "targetEcosystem",
    "targetLibrary",
    "fromVersion",
    "toVersion",
    "evidenceRefs",
    "summary",
    "findings",
    "warnings",
    "unknowns",
    "nextSteps",
    "citations",
    "applyAvailable",
  ],
);
const upgradesSection = obj(
  {
    preview: nullable(ref("PlanUpgradePreview")),
    guide: nullable(ref("UpgradeGuide")),
  },
  ["preview"],
);
const dependentsResult = obj(
  {
    libraryId: str(),
    version: nullable(str()),
    dependents: arr(
      obj(
        {
          libraryId: str(),
          version: nullable(str()),
          resolvedVersion: nullable(str()),
          relationKind: str(),
          specifier: nullable(str()),
          citation: str(),
        },
        ["libraryId", "version", "relationKind", "specifier", "citation"],
      ),
    ),
    paging: ref("Paging"),
  },
  ["libraryId", "version", "dependents", "paging"],
);

export const compositionSchemas: Record<string, unknown> = {
  ManifestInput: manifestInput,
  LockfileInput: lockfileInput,
  ResolvedPackage: resolvedPackage,
  CompositionEdge: compositionEdge,
  SourcedConstraint: sourcedConstraint,
  CompositionConflict: compositionConflict,
  CompositionRecipeStep: compositionRecipeStep,
  CompositionRecipe: compositionRecipe,
  CompositionResult: compositionResult,
  PlanUpgradePreview: planUpgradePreview,
  UpgradesSection: upgradesSection,
  DependentsResult: dependentsResult,
};
