import { ANSWER_SCHEMA_ID, ERROR_CODES } from "../constants";
import { DIRECT_TOOLS } from "../tools";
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

const errorEnvelope = obj(
  {
    code: ref("ErrorCode"),
    message: str(),
    actionable: str(),
    details: freeObject("Free-form diagnostic details without secrets."),
  },
  ["code", "message", "actionable"],
);
const paging = obj(
  {
    cursor: nullable(str()),
    nextCursor: nullable(str()),
    truncated: boolean(),
    limit: integer(),
  },
  ["cursor", "nextCursor", "truncated", "limit"],
);
const citation = obj(
  {
    id: str(),
    libraryId: str(),
    version: str(),
    snapshotId: str(),
    path: str(),
    line: integer(),
    url: str(),
    note: str(),
  },
  ["id"],
  { additionalProperties: true },
);
const warning = obj(
  {
    code: str(),
    message: str(),
    detail: str(),
  },
  ["code", "message"],
);
const nextStep = obj(
  {
    kind: str({ enum: ["cli", "api", "web", "doc"] }),
    label: str(),
    value: str(),
  },
  ["kind", "label", "value"],
);
const docsSection = obj(
  {
    libraryId: nullable(str()),
    requestedVersion: nullable(str()),
    servedVersion: nullable(str()),
    versionMatch: str({ enum: ["exact", "closest", "latest", "none"] }),
    snippets: arr(
      obj(
        {
          title: str(),
          body: str(),
          citation: str(),
          path: str(),
        },
        ["title", "body", "citation"],
      ),
    ),
  },
  [
    "libraryId",
    "requestedVersion",
    "servedVersion",
    "versionMatch",
    "snippets",
  ],
);
const codeSection = obj(
  {
    repo: str(),
    version: nullable(str()),
    commit: nullable(str()),
    snapshotId: nullable(str()),
    versionMatch: str({ enum: ["exact", "closest", "latest", "none"] }),
    entries: arr(freeObject("Tool-specific source-code result entries.")),
    paging: ref("Paging"),
  },
  [
    "repo",
    "version",
    "commit",
    "snapshotId",
    "versionMatch",
    "entries",
    "paging",
  ],
);

export const coreSchemas: Record<string, unknown> = {
  ErrorCode: { type: "string", enum: Object.values(ERROR_CODES) },
  ErrorEnvelope: errorEnvelope,
  ErrorResponse: obj(
    {
      requestId: str(),
      error: ref("ErrorEnvelope"),
    },
    ["error", "requestId"],
  ),
  DirectTool: { type: "string", enum: [...DIRECT_TOOLS] },
  Paging: paging,
  Citation: citation,
  Warning: warning,
  NextStep: nextStep,
  DocsSection: docsSection,
  CodeSection: codeSection,
  AnswerSchemaVersion: { const: "1" },
  AnswerSchemaId: { const: ANSWER_SCHEMA_ID },
};
