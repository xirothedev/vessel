import {
  ANSWER_SCHEMA_ID,
  ANSWER_SCHEMA_VERSION,
  DIRECT_TOOLS,
  ERROR_CODES,
  OPENAPI_INFO,
  OPENAPI_PATHS,
} from "../packages/contracts/src/index.ts";
import { writeFileSync } from "node:fs";

const spec = {
  openapi: "3.1.0",
  info: OPENAPI_INFO,
  "x-vessel": {
    answerSchemaVersion: ANSWER_SCHEMA_VERSION,
    answerSchemaId: ANSWER_SCHEMA_ID,
    planOnly: true,
    mcpReadOnly: true,
  },
  paths: Object.fromEntries(
    OPENAPI_PATHS.map((p) => [
      p,
      { get: { responses: { 200: { description: "OK" } } } },
    ]),
  ),
  components: {
    schemas: {
      ErrorCode: { type: "string", enum: Object.values(ERROR_CODES) },
      DirectTool: { type: "string", enum: [...DIRECT_TOOLS] },
      VesselAnswer: {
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
          status: { type: "string" },
          requestId: { type: "string" },
          citations: { type: "array", items: {} },
          warnings: { type: "array", items: {} },
          nextSteps: { type: "array", items: {} },
        },
      },
    },
  },
};
writeFileSync(
  new URL("../packages/contracts/openapi.json", import.meta.url),
  JSON.stringify(spec, null, 2) + "\n",
);
console.log("ok");
