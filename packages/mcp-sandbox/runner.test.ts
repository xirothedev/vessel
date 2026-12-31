import { expect, test } from "bun:test";
import {
  MCP_CODE_MODE_LIMITS as limits,
  VESSEL_METHODS,
  DIRECT_TOOLS,
  MCP_RESPONSE_BUDGETS as budgets,
} from "@vessel/contracts";

function run(code: string) {
  const result = Bun.spawnSync(
    [process.execPath, "--no-env-file", `${import.meta.dir}/runner.ts`],
    {
      env: {},
      stdin: Buffer.from(
        JSON.stringify({ code, methods: ["getDependents"] }) + "\n",
      ),
      timeout: 3500,
    },
  );
  expect(result.exitCode).toBe(0);
  return JSON.parse(result.stdout.toString());
}
test("guest receives only the approved bridge and JSON capabilities", () => {
  const out = run(
    `async () => {console.log('ready');return [Object.keys(vessel),Object.isFrozen(vessel),typeof process,typeof fetch,typeof Bun,typeof require,typeof eval,typeof Function,typeof bridge,typeof emit]}`,
  );
  expect(out).toEqual({
    status: "ok",
    logs: ["ready"],
    result: [["getDependents"], true, ...Array(8).fill("undefined")],
  });
});
test("only a single async arrow is accepted", () => {
  expect(run("async () => 42").result).toBe(42);
  expect(run("async () => {}").result).toBeNull();
  expect(run("async () => vessel.grepCode({})").code).toBe("tool_disabled");
  for (const code of [
    "return 42",
    "() => 42",
    "async () => 1; 2",
    "async function f(){}",
  ])
    expect(run(code).code).toBe("invalid_arguments");
});
test("guest exceptions and quota outcomes", () => {
  expect(run("async () => {throw Error()}").status).toBe("error");
  expect(run(`async () => 'x'.repeat(${limits.outputBytes})`).code).toBe(
    "output_limit",
  );
  expect(run("async () => new Uint8Array(70000000).length").status).toBe(
    "error",
  );
  expect(run("async () => {while(true){}}").code).toBe("sandbox_limit");
});
test("Blood runtime constants and bridge order agree with contracts", async () => {
  const api = `${import.meta.dir}/../../apps/api`;
  const source = await Bun.file(`${api}/mcp_sandbox.blood`).text();
  for (const [key, value] of Object.entries(limits)) {
    if (key === "memoryMb") continue;
    expect(source).toContain(
      `const ${key.replace(/[A-Z]/g, (c) => "_" + c).toUpperCase()}: u64 = ${value}`,
    );
  }
  expect(source).toContain(`const BASE_COST: u64 = ${budgets.baseCost}`);
  expect(source).toContain(`const METHOD_COST: u64 = ${budgets.methodCost}`);
  expect(await Bun.file(`${api}/mcp_dispatch.blood`).text()).toContain(
    `const DIRECT_BYTES: u64 = ${budgets.directBytes}`,
  );
  const registry = await Bun.file(`${api}/mcp_catalog.blood`).text();
  const policy = await Bun.file(`${api}/policy.blood`).text();
  const values = (s: string, key: string) =>
    JSON.parse(
      s
        .split(`const ${key}: Vec<str> = `)[1]
        .split("]")[0]
        .replace(/,\s*$/, "") + "]",
    );
  expect(values(policy, "DIRECT_TOOLS")).toEqual([...DIRECT_TOOLS]);
  for (const [method, tool] of Object.entries(VESSEL_METHODS))
    expect(registry).toContain('"' + tool + '" => "' + method.slice(7) + '"');
});
