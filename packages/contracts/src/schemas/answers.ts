import { ANSWER_SCHEMA_ID } from "../constants";
import { arr, integer, nullable, obj, ref, str } from "./helpers";

const upgradeGuide = obj(
  {
    libraryId: str(),
    fromVersion: nullable(str()),
    toVersion: nullable(str()),
    requirementsAndRecipes: arr(str()),
    changeEvents: arr(
      obj(
        {
          libraryId: str(),
          fromVersion: nullable(str()),
          toVersion: str(),
          changeKind: str(),
          breaking: str({ enum: ["yes", "no", "unknown"] }),
          summary: str(),
          evidence: str(),
          citation: str(),
        },
        [
          "libraryId",
          "fromVersion",
          "toVersion",
          "changeKind",
          "breaking",
          "summary",
          "evidence",
          "citation",
        ],
      ),
    ),
    warnings: arr(str()),
    citations: arr(str()),
  },
  [
    "libraryId",
    "fromVersion",
    "toVersion",
    "changeEvents",
    "warnings",
    "citations",
  ],
  { additionalProperties: true },
);

const creditBreakdown = obj(
  {
    method: str(),
    credits: { type: "number" },
  },
  ["method", "credits"],
);

const creditSummary = obj(
  {
    used: { type: "number" },
    remaining: nullable({ type: "number" }),
    breakdown: arr(ref("CreditBreakdown")),
  },
  ["used"],
);

const vesselAnswer = obj(
  {
    schemaVersion: { const: "1" },
    schemaId: { const: ANSWER_SCHEMA_ID },
    status: str({
      enum: [
        "ok",
        "not_found",
        "ambiguous",
        "preparing",
        "partial",
        "ambiguous_library",
        "version_not_found",
        "source_not_indexed",
        "error",
      ],
    }),
    requestId: str(),
    libraryId: nullable(str()),
    version: nullable(str()),
    aliases: arr(str()),
    candidates: arr(str()),
    availableVersions: arr(str()),
    suffixVersion: nullable(str()),
    requestedVersion: nullable(str()),
    servedVersion: nullable(str()),
    versionMatch: str({ enum: ["exact", "closest", "latest", "none"] }),
    retryAfterSeconds: integer({ minimum: 1 }),
    docs: nullable(ref("DocsSection")),
    composition: nullable(ref("CompositionResult")),
    upgrades: nullable(ref("UpgradesSection")),
    code: nullable(ref("CodeSection")),
    dependents: nullable(ref("DependentsResult")),
    credits: nullable(ref("CreditSummary")),
    citations: arr(ref("Citation")),
    warnings: arr(ref("Warning")),
    nextSteps: arr(ref("NextStep")),
    paging: nullable(ref("Paging")),
    error: nullable(ref("ErrorEnvelope")),
  },
  [
    "schemaVersion",
    "schemaId",
    "status",
    "requestId",
    "citations",
    "warnings",
    "nextSteps",
  ],
  { additionalProperties: true },
);

export const answerSchemas: Record<string, unknown> = {
  UpgradeGuide: upgradeGuide,
  CreditBreakdown: creditBreakdown,
  CreditSummary: creditSummary,
  VesselAnswer: vesselAnswer,
};
