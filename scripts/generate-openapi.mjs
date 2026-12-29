import {
  ANSWER_SCHEMA_ID,
  ANSWER_SCHEMA_VERSION,
  DIRECT_TOOLS,
  ERROR_CODES,
  OPENAPI_INFO,
  OPENAPI_PATHS,
  MCP_CODE_MODE_LIMITS,
  CLI_EXIT_CODES,
} from "../packages/contracts/src/index.ts";
import { writeFileSync } from "node:fs";

const errorSchema = {
  type: "object",
  required: ["error", "requestId"],
  properties: {
    requestId: { type: "string" },
    error: {
      type: "object",
      required: ["code", "message", "actionable"],
      properties: {
        code: { $ref: "#/components/schemas/ErrorCode" },
        message: { type: "string" },
        actionable: { type: "string" },
        details: { type: "object", additionalProperties: true },
      },
    },
  },
};

const paging = {
  type: "object",
  required: ["cursor", "nextCursor", "truncated", "limit"],
  properties: {
    cursor: { type: ["string", "null"] },
    nextCursor: { type: ["string", "null"] },
    truncated: { type: "boolean" },
    limit: { type: "integer" },
  },
};

const citation = {
  type: "object",
  required: ["id"],
  properties: {
    id: { type: "string" },
    libraryId: { type: "string" },
    version: { type: "string" },
    snapshotId: { type: "string" },
    path: { type: "string" },
    line: { type: "integer" },
    url: { type: "string" },
    note: { type: "string" },
  },
  additionalProperties: true,
};

const warning = {
  type: "object",
  required: ["code", "message"],
  properties: {
    code: { type: "string" },
    message: { type: "string" },
    detail: { type: "string" },
  },
};

const nextStep = {
  type: "object",
  required: ["kind", "label", "value"],
  properties: {
    kind: { type: "string", enum: ["cli", "api", "web", "doc"] },
    label: { type: "string" },
    value: { type: "string" },
  },
};

const vesselAnswer = {
  type: "object",
  required: [
    "schemaVersion",
    "schemaId",
    "status",
    "requestId",
    "citations",
    "warnings",
    "nextSteps",
  ],
  properties: {
    schemaVersion: { const: "1" },
    schemaId: { const: ANSWER_SCHEMA_ID },
    status: {
      type: "string",
      enum: ["ok", "not_found", "ambiguous", "preparing", "error"],
    },
    requestId: { type: "string" },
    libraryId: { type: ["string", "null"] },
    version: { type: ["string", "null"] },
    docs: { type: ["object", "null"], additionalProperties: true },
    composition: { type: ["object", "null"], additionalProperties: true },
    upgrades: { type: ["object", "null"], additionalProperties: true },
    code: { type: ["object", "null"], additionalProperties: true },
    citations: { type: "array", items: citation },
    warnings: { type: "array", items: warning },
    nextSteps: { type: "array", items: nextStep },
    paging: { anyOf: [paging, { type: "null" }] },
    error: {
      anyOf: [{ $ref: "#/components/schemas/ErrorEnvelope" }, { type: "null" }],
    },
  },
  additionalProperties: true,
};

function opSpec(method, spec) {
  const op = {
    operationId: (
      spec.method +
      "_" +
      spec.auth +
      "_" +
      Math.random().toString(36).slice(2, 8)
    ).replace(/[^a-zA-Z0-9_]/g, "_"),
    responses: {
      200: { description: spec.response || "OK" },
      400: {
        description: "Bad request",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      401: {
        description: "Unauthorized",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      403: {
        description: "Forbidden",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      404: {
        description: "Not found",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
      503: {
        description: "Unavailable",
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ErrorResponse" },
          },
        },
      },
    },
    "x-vessel-auth": spec.auth,
  };
  if (spec.request) op["x-vessel-request"] = spec.request;
  if (spec.response) op["x-vessel-response"] = spec.response;
  if (method === "post" || method === "put" || method === "patch") {
    op.requestBody = {
      required: false,
      content: {
        "application/json": {
          schema: { type: "object", additionalProperties: true },
        },
      },
    };
  }
  return op;
}

const paths = {};
for (const [p, methods] of Object.entries(OPENAPI_PATHS)) {
  paths[p] = {};
  for (const [m, spec] of Object.entries(methods)) {
    paths[p][m] = opSpec(m, spec);
  }
}

const spec = {
  openapi: "3.1.0",
  info: OPENAPI_INFO,
  "x-vessel": {
    answerSchemaVersion: ANSWER_SCHEMA_VERSION,
    answerSchemaId: ANSWER_SCHEMA_ID,
    planOnly: true,
    mcpReadOnly: true,
    codeModeLimits: MCP_CODE_MODE_LIMITS,
    cliExitCodes: CLI_EXIT_CODES,
  },
  paths,
  components: {
    schemas: {
      ErrorCode: { type: "string", enum: Object.values(ERROR_CODES) },
      ErrorEnvelope: errorSchema.properties.error,
      ErrorResponse: errorSchema,
      DirectTool: { type: "string", enum: [...DIRECT_TOOLS] },
      Paging: paging,
      Citation: citation,
      Warning: warning,
      NextStep: nextStep,
      VesselAnswer: vesselAnswer,
    },
    securitySchemes: {
      sessionCookie: { type: "apiKey", in: "cookie", name: "vessel_session" },
      bearerAuth: { type: "http", scheme: "bearer" },
    },
  },
};
writeFileSync(
  new URL("../packages/contracts/openapi.json", import.meta.url),
  JSON.stringify(spec, null, 2) + "\n",
);
console.log("ok");
