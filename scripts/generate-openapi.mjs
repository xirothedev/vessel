import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Bun loads the workspace TypeScript graph. Preserve the Node entry point used in CI.
if (!process.versions.bun) {
  execFileSync(
    "bun",
    [fileURLToPath(import.meta.url), ...process.argv.slice(2)],
    { stdio: "inherit" },
  );
  process.exit(0);
}
const {
  ANSWER_SCHEMA_ID,
  ANSWER_SCHEMA_VERSION,
  AUTH_SECURITY,
  CLI_EXIT_CODES,
  MCP_CODE_MODE_LIMITS,
  OPENAPI_ERROR_STATUSES,
  OPENAPI_INFO,
  OPENAPI_PATHS,
  OPENAPI_SCHEMAS,
  OPENAPI_SECURITY_SCHEMES,
  OAUTH_SCOPES,
} = await import("../packages/contracts/src/index");
import { writeFileSync } from "node:fs";

const SCHEMA_REF_PREFIX = "#/components/schemas/";
const schemaRef = (name) => ({ $ref: SCHEMA_REF_PREFIX + name });
const METHOD_ORDER = ["get", "post", "put", "patch", "delete"];

function getSchema(name, where) {
  if (!Object.prototype.hasOwnProperty.call(OPENAPI_SCHEMAS, name)) {
    throw new Error(`Unknown contract schema "${name}" referenced by ${where}`);
  }
  return OPENAPI_SCHEMAS[name];
}

function validateRefs(schemas) {
  const known = new Set(Object.keys(schemas));
  const walk = (value, path) => {
    if (Array.isArray(value)) {
      value.forEach((item, index) => walk(item, `${path}[${index}]`));
      return;
    }
    if (!value || typeof value !== "object") return;
    if (
      typeof value.$ref === "string" &&
      value.$ref.startsWith(SCHEMA_REF_PREFIX)
    ) {
      const name = value.$ref.slice(SCHEMA_REF_PREFIX.length);
      if (!known.has(name)) {
        throw new Error(`Dangling schema reference ${value.$ref} at ${path}`);
      }
    }
    for (const [key, child] of Object.entries(value)) {
      walk(child, `${path}.${key}`);
    }
  };
  walk(schemas, "components.schemas");
}

function operationId(method, path) {
  return `${method}_${path}`
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
}

function pathParameters(path) {
  return [...path.matchAll(/\{([^}]+)\}/g)].map((match) => ({
    name: match[1],
    in: "path",
    required: true,
    schema: { type: "string" },
  }));
}

function queryParameters(spec, where) {
  if (!spec.query) return [];
  const schema = getSchema(spec.query, where);
  const properties =
    schema && typeof schema === "object" ? schema.properties : null;
  if (!properties) {
    throw new Error(
      `Query schema "${spec.query}" at ${where} has no properties`,
    );
  }
  const required = new Set(
    Array.isArray(schema.required) ? schema.required : [],
  );
  return Object.entries(properties).map(([name, property]) => {
    const parameter = {
      name,
      in: "query",
      required: required.has(name),
      schema: property,
    };
    if (
      property &&
      typeof property === "object" &&
      typeof property.description === "string"
    ) {
      parameter.description = property.description;
    }
    return parameter;
  });
}

function requestBodyFor(spec, where) {
  if (spec.noRequestBody || !spec.request) return undefined;
  if (spec.method === "get" || spec.method === "delete") return undefined;
  getSchema(spec.request, `${where} request`);
  const contentType = spec.requestContentType ?? "application/json";
  return {
    required: spec.requestRequired !== false,
    content: {
      [contentType]: { schema: schemaRef(spec.request) },
    },
  };
}

function successResponse(spec, status, where) {
  const descriptions = {
    200: "OK",
    201: "Created",
    202: "Accepted",
    204: "No content",
    302: "Redirect",
  };
  const description = descriptions[status] ?? "OK";
  if (status === 204 || !spec.response) {
    const response = { description };
    if (status === 302) {
      response.headers = {
        Location: {
          description: "Validated redirect location",
          schema: { type: "string" },
        },
      };
    }
    return response;
  }
  getSchema(spec.response, `${where} response`);
  const contentType = spec.responseContentType ?? "application/json";
  const response = {
    description,
    content: {
      [contentType]: { schema: schemaRef(spec.response) },
    },
  };
  if (status === 302) {
    response.headers = {
      Location: {
        description: "Validated redirect location",
        schema: { type: "string" },
      },
    };
  }
  return response;
}

const ERROR_DESCRIPTIONS = {
  400: "Bad request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not found",
  405: "Method not allowed",
  409: "Conflict",
  413: "Content too large",
  415: "Unsupported media type",
  500: "Internal server error",
  429: "Rate limited",
  503: "Unavailable",
};

function errorResponse(status) {
  return {
    description: ERROR_DESCRIPTIONS[status] ?? "Error",
    content: {
      "application/json": { schema: schemaRef("ErrorResponse") },
    },
  };
}

function opSpec(method, path, spec) {
  const where = `${method.toUpperCase()} ${path}`;
  const operation = {
    operationId: operationId(method, path),
    responses: {},
    security: AUTH_SECURITY[spec.auth],
    "x-vessel-auth": spec.auth,
  };
  const parameters = [...pathParameters(path), ...queryParameters(spec, where)];
  if (parameters.length > 0) operation.parameters = parameters;
  const requestBody = requestBodyFor(spec, where);
  if (requestBody) operation.requestBody = requestBody;
  const successStatus = spec.status ?? 200;
  operation.responses[String(successStatus)] = successResponse(
    spec,
    successStatus,
    where,
  );
  if (path === "/mcp") {
    operation.responses["202"] = {
      description: "Notification accepted; empty response body",
    };
    operation.parameters = [
      {
        name: "MCP-Protocol-Version",
        in: "header",
        required: false,
        schema: {
          type: "string",
          enum: ["2025-06-18", "2025-11-25", "2026-07-28"],
        },
      },
    ];
    operation.description =
      "Single JSON-RPC request or notification. Bearer MCP API key or OAuth access token with mcp:read; code mode also requires mcp:code. Maximum body 4 MiB.";
  }
  if (method === "delete" && successStatus === 200) {
    operation.responses["204"] = { description: "No content" };
  }
  for (const status of OPENAPI_ERROR_STATUSES) {
    const failure = errorResponse(status);
    if (
      path.startsWith("/oauth/") &&
      path !== "/oauth/register" &&
      [400, 500].includes(status)
    ) {
      failure.content["application/json"].schema =
        schemaRef("OAuthErrorResponse");
    }
    if (path === "/api/readyz" && status === 503)
      failure.content["application/json"].schema = schemaRef("Ready");
    if (path === "/mcp" && status === 400)
      failure.content["application/json"].schema = {
        oneOf: [schemaRef("McpResponse"), schemaRef("ErrorResponse")],
      };
    operation.responses[String(status)] = failure;
  }
  if (spec.request) operation["x-vessel-request"] = spec.request;
  if (spec.response) operation["x-vessel-response"] = spec.response;
  return operation;
}

function sortedObject(entries) {
  return Object.fromEntries(
    [...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
}

const paths = sortedObject(
  Object.entries(OPENAPI_PATHS).map(([path, methods]) => {
    const ordered = METHOD_ORDER.filter((method) => methods[method]).map(
      (method) => [method, opSpec(method, path, methods[method])],
    );
    return [path, Object.fromEntries(ordered)];
  }),
);

const schemas = sortedObject(Object.entries(OPENAPI_SCHEMAS));
validateRefs(schemas);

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
    oauthScopes: [...OAUTH_SCOPES],
  },
  paths,
  components: {
    schemas,
    securitySchemes: OPENAPI_SECURITY_SCHEMES,
  },
};

const output = execFileSync(
  "bun",
  ["fmt", "--stdin-filepath=packages/contracts/openapi.json"],
  { input: JSON.stringify(spec), encoding: "utf8" },
);
if (process.argv.includes("--stdout")) process.stdout.write(output);
else
  writeFileSync(
    new URL("../packages/contracts/openapi.json", import.meta.url),
    output,
  );
