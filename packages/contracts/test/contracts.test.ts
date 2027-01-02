import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  ANSWER_SCHEMA_ID,
  ANSWER_SCHEMA_VERSION,
  CLI_EXIT_CODES,
  CODE_MODE_META_TOOLS,
  CORE_TOOLS,
  DEFAULT_TOOLS,
  DIRECT_TOOLS,
  ERROR_CODES,
  MAX_INLINE_FILE_BYTES,
  MAX_INLINE_FILES,
  MAX_INLINE_TOKENS,
  OPENAPI_INFO,
  OPENAPI_PATHS,
  PLAN_PREVIEW_APPLY_AVAILABLE,
  SOURCE_TOOLS,
  VESSEL_METHODS,
  answerEnvelope,
  effectiveTools,
  isCoreTool,
  isDefaultTool,
  isSourceTool,
  sourcePackEnabled,
  toolAllowed,
  toolPolicy,
} from "../src/index";
import { execSync } from "node:child_process";

describe("contracts source of truth", () => {
  test("answer schema version/id", () => {
    expect(ANSWER_SCHEMA_VERSION).toBe("1");
    expect(ANSWER_SCHEMA_ID).toBe("vessel.answer/v1");
  });

  test("openapi paths cover required surfaces", () => {
    const paths = Object.keys(OPENAPI_PATHS);
    for (const p of [
      "/api/healthz",
      "/api/readyz",
      "/api/auth/session",
      "/api/auth/csrf",
      "/api/credentials",
      "/api/credentials/{id}/config",
      "/api/libraries/{canonicalId}/dependents",
      "/api/search",
      "/api/composition/resolve",
      "/api/upgrade/guide",
      "/api/upgrade/plan-preview",
      "/api/jobs",
      "/api/admin/sources",
      "/api/admin/jobs",
      "/api/admin/diagnostics",
      "/api/admin/settings",
      "/mcp",
    ])
      expect(paths).toContain(p);
    expect(OPENAPI_PATHS["/api/composition/resolve"].post?.method).toBe("post");
    expect(OPENAPI_PATHS["/api/upgrade/plan-preview"].post?.method).toBe(
      "post",
    );
    expect(OPENAPI_PATHS["/mcp"].post?.auth).toBe("bearer");
  });

  test("tool policy parity", () => {
    expect(isCoreTool("resolve-library-id")).toBe(true);
    expect(isCoreTool("query-docs")).toBe(true);
    expect(isDefaultTool("search")).toBe(true);
    expect(isDefaultTool("get-dependents")).toBe(true);
    expect(isSourceTool("diff-code")).toBe(true);
    expect(toolAllowed("resolve-library-id", [], [], false)).toBe(true);
    expect(toolAllowed("search", [], [], false)).toBe(true);
    expect(toolAllowed("grep-code", [], [], false)).toBe(false);
    expect(toolAllowed("grep-code", ["grep-code"], [], false)).toBe(true);
    expect(toolAllowed("read-code", [], ["source-code"], false)).toBe(true);
    expect(toolAllowed("diff-code", ["read-code"], [], false)).toBe(false);
    expect(toolAllowed("diff-code", [], ["diff-code"], false)).toBe(true);
    expect(toolAllowed("find-symbol", [], [], true)).toBe(true);
    expect(sourcePackEnabled(["read-code"], [], false)).toBe(true);
    expect(sourcePackEnabled([], [], false)).toBe(false);
    expect(
      effectiveTools({
        allowlist: [],
        experimental: [],
        allExperimental: false,
      }),
    ).toEqual([
      "resolve-library-id",
      "query-docs",
      "search",
      "get-dependents",
      "resolve-composition",
      "get-upgrade-guide",
      "plan-upgrade",
    ]);
    expect(
      effectiveTools({
        allowlist: ["grep-code"],
        experimental: [],
        allExperimental: false,
      }),
    ).toContain("grep-code");
    expect(
      effectiveTools(
        { allowlist: ["grep-code"], experimental: [], allExperimental: true },
        { experimentalEnabled: false, allowedTools: ["search"] },
      ),
    ).not.toContain("grep-code");
    expect(
      effectiveTools(
        { allowlist: ["search"], experimental: [], allExperimental: false },
        { allowedTools: ["get-dependents"] },
      ),
    ).toEqual([...CORE_TOOLS]);
    expect(
      toolPolicy(
        {
          allowlist: ["search"],
          experimental: ["grep-code"],
          allExperimental: false,
        },
        { allowedTools: ["search"], experimentalEnabled: false },
      ),
    ).toEqual({
      allowlist: ["search"],
      experimental: [],
      allExperimental: false,
    });
  });

  test("direct tools and code mode method mapping", () => {
    expect(DIRECT_TOOLS).toContain("get-dependents");
    expect(DIRECT_TOOLS).toContain("plan-upgrade");
    expect(CODE_MODE_META_TOOLS).toEqual(["docs", "search", "execute"]);
    expect(VESSEL_METHODS["vessel.getDependents"]).toBe("get-dependents");
    expect(VESSEL_METHODS["vessel.planUpgrade"]).toBe("plan-upgrade");
    expect(Object.values(VESSEL_METHODS).sort()).toEqual(
      [...DIRECT_TOOLS].sort(),
    );
    expect(CORE_TOOLS).toEqual(["resolve-library-id", "query-docs"]);
    expect(SOURCE_TOOLS).toContain("diff-code");
    expect(DEFAULT_TOOLS).toContain("search");
  });

  test("errors and limits", () => {
    expect(ERROR_CODES.workspacePathDenied).toBe("workspace_path_denied");
    expect(ERROR_CODES.toolDisabled).toBe("tool_disabled");
    expect(ERROR_CODES.sourceNotIndexed).toBe("source_not_indexed");
    expect(ERROR_CODES.invalidToken).toBe("invalid_token");
    expect(ERROR_CODES.insufficientScope).toBe("insufficient_scope");
    expect(ERROR_CODES.invalidTarget).toBe("invalid_target");
    expect(ERROR_CODES.invalidGrant).toBe("invalid_grant");
    expect(ERROR_CODES.accessDenied).toBe("access_denied");
    expect(ERROR_CODES.invalidScope).toBe("invalid_scope");
    expect(ERROR_CODES.invalidRequest).toBe("invalid_request");
    expect(ERROR_CODES.unsupportedGrantType).toBe("unsupported_grant_type");
    expect(ERROR_CODES.invalidClient).toBe("invalid_client");
    expect(ERROR_CODES.unauthorizedClient).toBe("unauthorized_client");
    expect(ERROR_CODES.serverError).toBe("server_error");
    expect(ERROR_CODES.temporarilyUnavailable).toBe("temporarily_unavailable");
    expect(ERROR_CODES.registrationDisabled).toBe("registration_disabled");
    expect(ERROR_CODES.invalidRedirectUri).toBe("invalid_redirect_uri");
    expect(ERROR_CODES.invalidClientMetadata).toBe("invalid_client_metadata");
    expect(MAX_INLINE_FILE_BYTES).toBe(262144);
    expect(MAX_INLINE_FILES).toBe(64);
    expect(MAX_INLINE_TOKENS).toBe(100000);
    expect(PLAN_PREVIEW_APPLY_AVAILABLE).toBe(false);
    expect(CLI_EXIT_CODES.ok).toBe(0);
    expect(CLI_EXIT_CODES.usage).toBe(2);
    expect(CLI_EXIT_CODES.denied).toBe(4);
  });

  test("answer envelope defaults", () => {
    const a = answerEnvelope({ status: "ok", requestId: "r1" });
    expect(a.schemaVersion).toBe("1");
    expect(a.schemaId).toBe(ANSWER_SCHEMA_ID);
    expect(a.citations).toEqual([]);
    expect(a.warnings).toEqual([]);
    expect(a.nextSteps).toEqual([]);
  });
});

describe("openapi drift", () => {
  test("Blood errors and scopes match the public contract", () => {
    const surface = readFileSync(
      new URL("../../core/surface.blood", import.meta.url),
      "utf8",
    );
    const policy = readFileSync(
      new URL("../../../apps/api/policy.blood", import.meta.url),
      "utf8",
    );
    for (const code of Object.values(ERROR_CODES))
      expect(surface).toContain('=> "' + code + '"');
    for (const name of [
      ...DIRECT_TOOLS,
      "mcp:read",
      "mcp:code",
      "api:read",
      "api:write",
      "admin",
    ])
      expect(policy).toContain('"' + name + '"');
  });
  test("generated openapi matches source", () => {
    const generated = execSync("node scripts/generate-openapi.mjs --stdout", {
      encoding: "utf8",
      cwd: new URL("../../..", import.meta.url).pathname,
    });
    expect(generated).toBe(
      readFileSync(new URL("../openapi.json", import.meta.url), "utf8"),
    );
    const spec = JSON.parse(
      readFileSync(
        new URL("../../../packages/contracts/openapi.json", import.meta.url)
          .pathname,
        "utf8",
      ),
    );
    expect(spec.openapi).toBe("3.1.0");
    expect(spec.info.title).toBe(OPENAPI_INFO.title);
    expect(spec["x-vessel"].answerSchemaVersion).toBe(ANSWER_SCHEMA_VERSION);
    expect(spec["x-vessel"].answerSchemaId).toBe(ANSWER_SCHEMA_ID);
    expect(spec["x-vessel"].planOnly).toBe(true);
    expect(spec["x-vessel"].mcpReadOnly).toBe(true);
    expect(spec.components.schemas.ErrorCode.enum.sort()).toEqual(
      Object.values(ERROR_CODES).sort(),
    );
    expect(spec.components.schemas.DirectTool.enum).toEqual([...DIRECT_TOOLS]);
    const paths = Object.keys(spec.paths).sort();
    expect(paths).toEqual(Object.keys(OPENAPI_PATHS).sort());
    for (const [p, methods] of Object.entries(OPENAPI_PATHS)) {
      for (const m of Object.keys(methods)) {
        expect(spec.paths[p][m]).toBeTruthy();
      }
    }
  });
});
