import { describe, expect, test } from "bun:test";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  AUTH_SECURITY,
  OPENAPI_ERROR_STATUSES,
  OPENAPI_PATHS,
  OPENAPI_SCHEMAS,
} from "../src/index";

type Media = { schema: { $ref: string } };
type Operation = {
  operationId: string;
  requestBody: { content: Record<string, Media> };
  security: Record<string, string[]>[];
  "x-vessel-auth": string;
};
const root = new URL("../../..", import.meta.url).pathname;
const specPath = new URL(
  "../../../packages/contracts/openapi.json",
  import.meta.url,
).pathname;
const runGenerator = () =>
  execSync("node scripts/generate-openapi.mjs --stdout", {
    cwd: root,
    encoding: "utf8",
  });
const readSpecText = () => readFileSync(specPath, "utf8");
const readSpec = () => JSON.parse(readSpecText());
function resolveRef(spec: ReturnType<typeof readSpec>, ref: string) {
  expect(ref).toStartWith("#/components/schemas/");
  return spec.components.schemas[ref.slice("#/components/schemas/".length)];
}
function collectRefs(value: unknown, refs: string[] = []): string[] {
  if (Array.isArray(value)) {
    value.forEach((v) => collectRefs(v, refs));
    return refs;
  }
  if (!value || typeof value !== "object") return refs;
  const record = value as Record<string, unknown>;
  if (typeof record.$ref === "string") refs.push(record.$ref);
  for (const child of Object.values(record)) collectRefs(child, refs);
  return refs;
}

describe("openapi generation", () => {
  test("includes OAuth, consent, metrics, and well-known paths", () => {
    const spec = readSpec();
    for (const path of [
      "/.well-known/oauth-protected-resource/mcp",
      "/.well-known/oauth-protected-resource",
      "/.well-known/oauth-authorization-server",
      "/oauth/authorize",
      "/oauth/token",
      "/oauth/register",
      "/oauth/revoke",
      "/api/oauth/consent",
      "/metrics",
    ]) {
      expect(Object.keys(spec.paths)).toContain(path);
      expect(Object.keys(OPENAPI_PATHS)).toContain(path);
    }
    expect(spec.paths["/oauth/authorize"].get).toBeTruthy();
    expect(spec.paths["/oauth/authorize"].post).toBeTruthy();
    expect(spec.paths["/api/oauth/consent"].get).toBeTruthy();
    expect(spec.paths["/api/oauth/consent"].post).toBeTruthy();
    expect(
      spec.paths["/.well-known/oauth-protected-resource/mcp"].get.responses[
        "200"
      ].content["application/json"].schema.$ref,
    ).toBe("#/components/schemas/ProtectedResourceMetadata");
    expect(
      spec.paths["/.well-known/oauth-authorization-server"].get.responses["200"]
        .content["application/json"].schema.$ref,
    ).toBe("#/components/schemas/AuthorizationServerMetadata");
    expect(
      spec.paths["/metrics"].get.responses["200"].content["text/plain"].schema
        .$ref,
    ).toBe("#/components/schemas/Metrics");
  });

  test("operationIds are stable method_path identifiers with no randomness", () => {
    const spec = readSpec();
    const generatorSource = readFileSync(
      new URL("../../../scripts/generate-openapi.mjs", import.meta.url)
        .pathname,
      "utf8",
    );
    expect(generatorSource).not.toContain(["Math", "random"].join("."));
    expect(spec.paths["/api/healthz"].get.operationId).toBe("get_api_healthz");
    const ids: string[] = [];
    for (const [path, methods] of Object.entries(spec.paths)) {
      for (const [method, operation] of Object.entries(
        methods as Record<string, Operation>,
      )) {
        const expected = `${method}_${path}`
          .replace(/[^a-zA-Z0-9]+/g, "_")
          .replace(/^_+|_+$/g, "")
          .toLowerCase();
        expect(operation.operationId).toBe(expected);
        expect(operation.operationId).toMatch(/^[a-z0-9]+(_[a-z0-9]+)*$/);
        ids.push(operation.operationId);
      }
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("deterministic byte-for-byte generation across two runs", () => {
    const first = runGenerator();
    const second = runGenerator();
    expect(second).toBe(first);
    expect(readSpecText()).toBe(first);
  });

  test("no generic requestBody placeholders for implemented endpoints", () => {
    const spec = readSpec();
    for (const [path, methods] of Object.entries(spec.paths)) {
      for (const [method, operation] of Object.entries(
        methods as Record<string, Operation>,
      )) {
        const pathSpec =
          OPENAPI_PATHS[path][method as keyof (typeof OPENAPI_PATHS)[string]]!;
        if (pathSpec.request) {
          expect(operation.requestBody).toBeTruthy();
          const content = operation.requestBody.content;
          const contentType = pathSpec.requestContentType ?? "application/json";
          expect(Object.keys(content)).toEqual([contentType]);
          const ref = content[contentType].schema.$ref;
          expect(ref).toBe(`#/components/schemas/${pathSpec.request}`);
          const schema = resolveRef(spec, ref);
          expect(schema.type === "object" || schema.oneOf).toBeTruthy();
          expect(Object.keys(schema.properties ?? {}).length).toBeGreaterThan(
            0,
          );
        } else if (method !== "get" && method !== "delete") {
          expect(operation.requestBody).toBeUndefined();
        }
        if (operation.requestBody) {
          for (const media of Object.values(operation.requestBody.content)) {
            expect(media.schema.$ref).toStartWith("#/components/schemas/");
            expect(media.schema).not.toEqual({
              type: "object",
              additionalProperties: true,
            });
          }
        }
      }
    }
  });

  test("security mapping matches auth and schemes exist", () => {
    const spec = readSpec();
    expect(spec.components.securitySchemes.sessionCookie).toMatchObject({
      type: "apiKey",
      in: "cookie",
      name: "vessel_session",
    });
    expect(spec.components.securitySchemes.bearerAuth).toEqual({
      type: "http",
      scheme: "bearer",
    });
    for (const [path, methods] of Object.entries(spec.paths)) {
      for (const [method, operation] of Object.entries(
        methods as Record<string, Operation>,
      )) {
        const auth =
          OPENAPI_PATHS[path][method as keyof (typeof OPENAPI_PATHS)[string]]!
            .auth;
        expect(operation["x-vessel-auth"]).toBe(auth);
        expect(operation.security).toEqual(AUTH_SECURITY[auth]);
        for (const requirement of operation.security) {
          for (const scheme of Object.keys(requirement)) {
            expect(spec.components.securitySchemes[scheme]).toBeTruthy();
          }
        }
      }
    }
    expect(spec.paths["/mcp"].post.security).toEqual([{ bearerAuth: [] }]);
    expect(spec.paths["/api/oauth/consent"].post.security).toEqual([
      { sessionCookie: [] },
    ]);
    expect(spec.paths["/api/search"].get.security).toEqual([
      { sessionCookie: [] },
      { bearerAuth: [] },
    ]);
  });

  test("concrete response refs, error statuses, parameters, and TS registry parity", () => {
    const spec = readSpec();
    expect(Object.keys(spec.components.schemas).sort()).toEqual(
      Object.keys(OPENAPI_SCHEMAS).sort(),
    );
    const statuses = new Set<string>();
    for (const [path, methods] of Object.entries(OPENAPI_PATHS)) {
      for (const [method, pathSpec] of Object.entries(methods)) {
        const operation = spec.paths[path][method];
        const successStatus = String(pathSpec.status ?? 200);
        for (const status of Object.keys(operation.responses))
          statuses.add(status);
        for (const status of OPENAPI_ERROR_STATUSES) {
          const response = operation.responses[String(status)];
          expect(response).toBeTruthy();
          if (path === "/mcp" && status === 400) {
            expect(response.content["application/json"].schema.oneOf).toEqual([
              { $ref: "#/components/schemas/McpResponse" },
              { $ref: "#/components/schemas/ErrorResponse" },
            ]);
            expect(operation.responses["202"].content).toBeUndefined();
            expect(operation.parameters[0].name).toBe("MCP-Protocol-Version");
            continue;
          }
          expect(response.content["application/json"].schema.$ref).toBe(
            path === "/api/readyz" && status === 503
              ? "#/components/schemas/Ready"
              : path.startsWith("/oauth/") &&
                  path !== "/oauth/register" &&
                  [400, 500].includes(status)
                ? "#/components/schemas/OAuthErrorResponse"
                : "#/components/schemas/ErrorResponse",
          );
        }
        if (pathSpec.response) {
          const contentType =
            pathSpec.responseContentType ?? "application/json";
          const ref =
            operation.responses[successStatus].content[contentType].schema.$ref;
          expect(ref).toBe(`#/components/schemas/${pathSpec.response}`);
          expect(resolveRef(spec, ref)).toBeTruthy();
        }
        for (const param of operation.parameters ?? []) {
          if (param.in === "path") {
            expect(path).toContain(`{${param.name}}`);
            expect(param.required).toBe(true);
          }
        }
        if (path.includes("{")) {
          expect(
            (operation.parameters ?? []).some(
              (p: { in: string }) => p.in === "path",
            ),
          ).toBe(true);
        }
      }
    }
    for (const status of [
      "200",
      "201",
      "204",
      ...OPENAPI_ERROR_STATUSES.map(String),
    ]) {
      expect(statuses.has(status)).toBe(true);
    }
    const allRefs = collectRefs(spec);
    for (const ref of allRefs) {
      expect(ref).toStartWith("#/components/schemas/");
      expect(resolveRef(spec, ref)).toBeTruthy();
    }
  });
});
