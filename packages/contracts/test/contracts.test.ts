import { describe, expect, test } from "bun:test";
import {
  ANSWER_SCHEMA_VERSION,
  CORE_TOOLS,
  DEFAULT_ON_TOOLS,
  DIRECT_TOOLS,
  ERROR_CODES,
  OPENAPI_PATHS,
  PLAN_PREVIEW_APPLY_AVAILABLE,
  SOURCE_CODE_TOOLS,
  effectiveTools,
  isCoreTool,
  makeAnswer,
  toolAllowed,
} from "../src/index.ts";

describe("contracts v1", () => {
  test("answer schema is v1", () => {
    const a = makeAnswer({ status: "ok", requestId: "r1" });
    expect(a.schemaVersion).toBe("1");
    expect(a.schemaId).toBe("vessel.answer/v1");
    expect(a.citations).toEqual([]);
    expect(PLAN_PREVIEW_APPLY_AVAILABLE).toBe(false);
  });

  test("core tools always on", () => {
    for (const t of CORE_TOOLS)
      expect(toolAllowed(t, [], [], false)).toBe(true);
    expect(isCoreTool("resolve-library-id")).toBe(true);
    expect(isCoreTool("search")).toBe(false);
  });

  test("default vessel tools on when allowlist empty", () => {
    for (const t of DEFAULT_ON_TOOLS)
      expect(toolAllowed(t, [], [], false)).toBe(true);
    expect(toolAllowed("grep-code", [], [], false)).toBe(false);
  });

  test("source tools require opt-in", () => {
    expect(toolAllowed("grep-code", ["grep-code"], [], false)).toBe(true);
    expect(toolAllowed("grep-code", [], ["source-code"], false)).toBe(true);
    expect(toolAllowed("grep-code", [], [], true)).toBe(true);
    expect(toolAllowed("read-code", [], [], false)).toBe(false);
  });

  test("diff-code requires source pack and assumes it when switched on", () => {
    expect(toolAllowed("diff-code", [], [], false)).toBe(false);
    expect(toolAllowed("diff-code", ["diff-code"], [], false)).toBe(true); // assumes/enables pack
    expect(
      toolAllowed("diff-code", ["diff-code", "grep-code"], [], false),
    ).toBe(true);
    expect(toolAllowed("diff-code", [], ["diff-code"], false)).toBe(true);
    expect(toolAllowed("diff-code", [], [], true)).toBe(true);
  });

  test("effective tools filtered", () => {
    const tools = effectiveTools([], [], false);
    expect(tools).toContain("resolve-library-id");
    expect(tools).toContain("search");
    expect(tools).not.toContain("grep-code");
  });

  test("error codes stable", () => {
    expect(ERROR_CODES.workspacePathDenied).toBe("workspace_path_denied");
    expect(ERROR_CODES.toolDisabled).toBe("tool_disabled");
    expect(ERROR_CODES.sourceNotIndexed).toBe("source_not_indexed");
  });

  test("openapi includes key paths", () => {
    expect(OPENAPI_PATHS).toContain("/api/libraries/{canonicalId}/dependents");
    expect(OPENAPI_PATHS).toContain("/api/composition/resolve");
    expect(OPENAPI_PATHS).toContain("/mcp");
  });

  test("direct tools list contains context7 compat and source tools", () => {
    expect(DIRECT_TOOLS).toContain("resolve-library-id");
    expect(DIRECT_TOOLS).toContain("query-docs");
    expect(DIRECT_TOOLS).toContain("get-upgrade-guide");
    for (const t of SOURCE_CODE_TOOLS) expect(DIRECT_TOOLS).toContain(t);
  });

  test("openapi artifact matches shared contract", async () => {
    const spec = await Bun.file(
      new URL("../openapi.json", import.meta.url),
    ).json();
    expect(spec.openapi).toBe("3.1.0");
    expect(spec["x-vessel"].answerSchemaVersion).toBe(ANSWER_SCHEMA_VERSION);
    expect(spec.paths["/api/libraries/{canonicalId}/dependents"]).toBeTruthy();
    expect(spec.paths["/mcp"]).toBeTruthy();
    expect(spec.components.schemas.ErrorCode.enum).toContain("tool_disabled");
  });
});
