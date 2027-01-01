import { expect, test } from "bun:test";
import {
  CORE_TOOLS,
  SOURCE_TOOLS,
  effectiveTools,
  toolPolicy,
} from "../src/index";

test("diff expands before caps and normalized configs cannot restore denied prerequisites", () => {
  const config = {
    allowlist: [],
    experimental: ["diff-code"],
    allExperimental: false,
  };
  const source = (experimental: string[]) =>
    effectiveTools({ ...config, experimental }).filter((name) =>
      SOURCE_TOOLS.some((tool) => tool === name),
    );
  expect(source(["source-code"])).toEqual(SOURCE_TOOLS.slice(0, 4));
  expect(source(["code-tools"])).toEqual(SOURCE_TOOLS.slice(0, 4));
  expect(source(["diff-code"])).toEqual([...SOURCE_TOOLS]);
  expect(
    effectiveTools({ ...config, experimental: [], allowlist: ["read-code"] }),
  ).toEqual([...CORE_TOOLS, "read-code"]);
  for (const policy of [
    { allowedTools: ["read-code", "diff-code"] },
    { allowedExperimentalTools: ["read-code", "diff-code"] },
  ]) {
    const narrowed = toolPolicy(config, policy);
    expect(effectiveTools(narrowed)).toEqual(effectiveTools(config, policy));
    expect(effectiveTools(narrowed)).not.toContain("diff-code");
    expect(effectiveTools(narrowed)).not.toContain("grep-code");
  }
});
