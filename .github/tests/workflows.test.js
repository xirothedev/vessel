import { expect, test } from "bun:test";

const root = new URL("../../", import.meta.url);
const ci = Bun.YAML.parse(
  await Bun.file(new URL(".github/workflows/ci.yml", root)).text(),
);
const bench = Bun.YAML.parse(
  await Bun.file(new URL(".github/workflows/bench.yml", root)).text(),
);
const bun = Bun.YAML.parse(
  await Bun.file(new URL(".github/actions/setup-bun/action.yml", root)).text(),
);
const blood = Bun.YAML.parse(
  await Bun.file(
    new URL(".github/actions/setup-blood/action.yml", root),
  ).text(),
);
const filter = ci.jobs.changes.steps.find((step) => step.id === "filter");
const filters = Bun.YAML.parse(String(filter.with?.filters));

function matches(patterns, path) {
  return (
    patterns.some(
      (pattern) =>
        !pattern.startsWith("!") && new Bun.Glob(pattern).match(path),
    ) &&
    !patterns.some(
      (pattern) =>
        pattern.startsWith("!") && new Bun.Glob(pattern.slice(1)).match(path),
    )
  );
}

test("CI keeps repository checks independent and runs quality and parity in parallel", () => {
  expect(Object.keys(ci.jobs).sort()).toEqual([
    "changes",
    "checks",
    "ci-success",
    "postgres-redis-parity",
    "quality",
  ]);
  expect(ci.jobs.checks.needs).toBeUndefined();
  expect(ci.jobs.quality.needs).toEqual(["changes"]);
  expect(ci.jobs["postgres-redis-parity"].needs).toEqual(["changes"]);
  expect(ci.jobs.quality.if).toContain(
    "needs.changes.outputs.quality == 'true'",
  );
  expect(ci.jobs["postgres-redis-parity"].if).toContain(
    "needs.changes.outputs.parity == 'true'",
  );
  expect(
    ci.jobs.checks.steps.some(
      (step) => step.run === "bun test ./.github/tests",
    ),
  ).toBe(true);
});

test("draft transitions cancel stale PR work without cancelling main runs", () => {
  expect(ci.on.pull_request?.types).toEqual([
    "opened",
    "synchronize",
    "reopened",
    "ready_for_review",
    "converted_to_draft",
  ]);
  expect(ci.concurrency.group).toContain("github.workflow");
  expect(ci.concurrency.group).toContain("github.ref");
  expect(ci.concurrency["cancel-in-progress"]).toBe(
    "${{ github.event_name == 'pull_request' }}",
  );
  for (const job of Object.values(ci.jobs)) {
    expect(job.if).toContain("github.event.pull_request.draft != true");
  }
});

test("change detection needs no PR checkout and manual dispatch can force every gate", () => {
  expect(ci.jobs.changes.permissions?.["pull-requests"]).toBe("read");
  const checkout = ci.jobs.changes.steps.find((step) =>
    step.uses?.startsWith("actions/checkout@"),
  );
  expect(checkout.if).toContain("github.event_name != 'pull_request'");
  expect(checkout.with?.["fetch-depth"]).toBe(2);
  expect(filter.with?.["predicate-quantifier"]).toBe("some-with-excludes");
  expect(filter.if).toBe("inputs.force_all != true");
  expect(ci.on.workflow_dispatch?.inputs?.force_all).toMatchObject({
    type: "boolean",
    default: true,
  });
  expect(
    ci.jobs.changes.steps.some(
      (step) => step.if === "inputs.force_all == true" && step.run,
    ),
  ).toBe(true);
  for (const name of ["quality", "parity"]) {
    expect(ci.jobs.changes.outputs?.[name]).toBe(
      `\${{ inputs.force_all == true && 'true' || steps.filter.outputs.${name} }}`,
    );
  }
});

test.each([
  ["apps/web/app/page.tsx", true, false],
  ["apps/api/main.blood", true, true],
  ["packages/store/package.blood", true, true],
  ["packages/store/sqlite/ffi/vessel_fts.c", true, true],
  ["packages/ui/src/button.tsx", true, false],
  ["packages/contracts/package.json", true, false],
  ["package.json", true, false],
  ["bun.lock", true, false],
  ["bunfig.toml", true, false],
  ["package.lock", true, true],
  ["workspace.blood", true, true],
  ["tsconfig.base.json", true, false],
  ["turbo.json", true, false],
  ["scripts/generate-openapi.mjs", true, false],
  ["scripts/test-pg.sh", false, true],
  ["scripts/bench-storage.sh", false, false],
  [".github/actions/setup-bun/action.yml", true, false],
  [".github/actions/setup-blood/action.yml", true, true],
  [".github/workflows/ci.yml", true, true],
  [".github/workflows/bench.yml", false, false],
  [".github/tests/workflows.test.js", false, false],
  ["packages/store/GLOSSARY.md", false, false],
  ["apps/web/README.md", false, false],
  ["README.md", false, false],
])("%s selects quality=%s parity=%s", (path, quality, parity) => {
  expect(matches(filters.quality, path)).toBe(quality);
  expect(matches(filters.parity, path)).toBe(parity);
});

test("one aggregate check waits for every gate and rejects failed or cancelled jobs", () => {
  const aggregate = ci.jobs["ci-success"];
  expect(aggregate.if).toContain("always()");
  expect(aggregate.needs?.toSorted()).toEqual(
    Object.keys(ci.jobs)
      .filter((name) => name !== "ci-success")
      .sort(),
  );
  expect(aggregate.steps[0].run).toContain('test -n "$RESULTS"');
  expect(aggregate.steps[0].run).toContain("success|skipped) ;;");
  expect(aggregate.steps[0].run).toContain("exit 1");
});

test("Bun setup uses the manifest version and an optional, failure-tolerant install cache", () => {
  expect(bun.runs.using).toBe("composite");
  expect(bun.inputs?.install.default).toBe("true");
  const setup = bun.runs.steps.find((step) =>
    step.uses?.startsWith("oven-sh/setup-bun@"),
  );
  expect(setup.id).toBe("bun");
  expect(setup.with).toEqual({ "bun-version-file": "package.json" });
  const cache = bun.runs.steps.find((step) =>
    step.uses?.startsWith("actions/cache@"),
  );
  expect(cache.if).toBe("inputs.install == 'true'");
  expect(cache["continue-on-error"]).toBe(true);
  expect(cache.with?.path).toBe("~/.bun/install/cache");
  for (const input of [
    "runner.os",
    "runner.arch",
    "steps.bun.outputs.bun-version",
  ]) {
    expect(cache.with?.key).toContain(input);
    expect(cache.with?.["restore-keys"]).toContain(input);
  }
  expect(cache.with?.key).toContain("hashFiles('bun.lock')");
  const install = bun.runs.steps.find(
    (step) => step.run === "bun install --frozen-lockfile",
  );
  expect(install.if).toBe("inputs.install == 'true'");
  expect(install.if).not.toContain("cache-hit");
  expect(install.shell).toBe("bash");
  const checks = ci.jobs.checks.steps.find(
    (step) => step.uses === "./.github/actions/setup-bun",
  );
  expect(checks.with?.install).toBe("false");
  expect(
    ci.jobs.quality.steps.some(
      (step) => step.uses === "./.github/actions/setup-bun",
    ),
  ).toBe(true);
});

test.each([ci.jobs["postgres-redis-parity"], bench.jobs["storage-bench"]])(
  "Blood-only jobs do not install Bun or JavaScript dependencies",
  (job) => {
    expect(
      job.steps.some((step) => step.uses === "./.github/actions/setup-blood"),
    ).toBe(true);
    for (const step of job.steps) {
      expect(step.uses ?? "").not.toContain("setup-bun");
      expect(step.run ?? "").not.toMatch(/\bbun(?:x)?\b/);
      expect(step.with?.path ?? "").not.toContain(".bun");
    }
  },
);

test("every job has bounded runtime and least-privilege permissions", () => {
  for (const workflow of [ci, bench]) {
    expect(workflow.permissions).toEqual({});
    for (const job of Object.values(workflow.jobs)) {
      expect(job["runs-on"]).toBe("ubuntu-latest");
      expect(job["timeout-minutes"]).toBeGreaterThan(0);
      expect(job["timeout-minutes"]).toBeLessThanOrEqual(60);
      for (const step of job.steps.filter((step) =>
        step.uses?.startsWith("actions/checkout@"),
      )) {
        expect(step.with?.["persist-credentials"]).toBe(false);
        expect(job.permissions?.contents).toBe("read");
      }
    }
  }
  expect(bench.jobs["storage-bench"].if).toBe(
    "github.repository == 'xirothedev/vessel'",
  );
  expect(
    ci.jobs["postgres-redis-parity"].steps.find((step) =>
      step.name?.startsWith("Verify cleanup"),
    )?.if,
  ).toBe("always()");
});

test("remote actions stay SHA-pinned and local action paths exist", async () => {
  const steps = [
    ...Object.values(ci.jobs).flatMap((job) => job.steps),
    ...Object.values(bench.jobs).flatMap((job) => job.steps),
    ...bun.runs.steps,
    ...blood.runs.steps,
  ];
  for (const step of steps) {
    if (!step.uses) continue;
    if (step.uses.startsWith("./")) {
      expect(
        await Bun.file(new URL(`${step.uses}/action.yml`, root)).exists(),
      ).toBe(true);
    } else {
      expect(step.uses).toMatch(/^[\w.-]+\/[\w./-]+@[a-f0-9]{40}$/);
    }
  }
});
