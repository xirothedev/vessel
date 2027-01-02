import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ci = Bun.YAML.parse(
  await Bun.file(new URL("../workflows/ci.yml", import.meta.url)).text(),
);

function withTempDirectory(run) {
  const directory = mkdtempSync(join(tmpdir(), "vessel-ci-"));
  try {
    return run(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function runStep(step, env, cwd) {
  return withTempDirectory((directory) => {
    const outputFile = join(directory, "output");
    writeFileSync(outputFile, "");
    const result = Bun.spawnSync(["bash", "-c", step.run], {
      cwd,
      env: { PATH: process.env.PATH, GITHUB_OUTPUT: outputFile, ...env },
    });
    return { result, outputs: readFileSync(outputFile, "utf8") };
  });
}

function withMerge(check) {
  return withTempDirectory((cwd) => {
    const git = (...args) => {
      const result = Bun.spawnSync(
        [
          "git",
          "-c",
          "user.name=Vessel CI",
          "-c",
          "user.email=vessel-ci@example.invalid",
          "-c",
          "commit.gpgsign=false",
          ...args,
        ],
        {
          cwd,
          env: { PATH: process.env.PATH, HOME: cwd, GIT_CONFIG_NOSYSTEM: "1" },
        },
      );
      if (!result.success) throw new Error(result.stderr.toString());
      return result.stdout.toString().trim();
    };

    git("init", "-q", "-b", "main");
    git("commit", "-q", "--allow-empty", "-m", "Base");
    const base = git("rev-parse", "HEAD");
    git("switch", "-q", "-c", "feature");
    writeFileSync(
      join(cwd, "feature.txt"),
      "submitted line with whitespace \n",
    );
    git("add", "feature.txt");
    git("commit", "-q", "-m", "Add feature");
    git("switch", "-q", "main");
    git("merge", "-q", "--no-ff", "-m", "Merge feature", "feature");
    check({ base, cwd, git });
  });
}

test("filtered manual CI uses a merge's first parent as its base", () => {
  const steps = ci.jobs.changes.steps;
  const manualBase = steps.find((step) => step.id === "manual-base");
  const filter = steps.find((step) => step.id === "filter");
  expect(manualBase?.if).toBe(
    "github.event_name == 'workflow_dispatch' && inputs.force_all != true",
  );
  expect(filter.with.base).toBe("${{ steps.manual-base.outputs.sha }}");

  withMerge(({ base, cwd }) => {
    const { result, outputs } = runStep(manualBase, {}, cwd);
    expect(result.success).toBe(true);
    expect(outputs).toBe(`sha=${base}\n`);
  });
});

test.each([
  ["force all", "true", "", "", "quality=true\nparity=true\n"],
  [
    "affected quality only",
    "false",
    "true",
    "false",
    "quality=true\nparity=false\n",
  ],
  ["unaffected", "false", "false", "false", "quality=false\nparity=false\n"],
  ["missing quality", "false", "", "false", null],
  ["missing parity", "false", "true", "", null],
  ["invalid parity", "false", "true", "unknown", null],
])("gate selection: %s", (_name, forceAll, quality, parity, output) => {
  const step = ci.jobs.changes.steps.find((entry) => entry.id === "gates");
  expect(step).toBeDefined();

  const { result, outputs } = runStep(step, {
    FORCE_ALL: forceAll,
    QUALITY: quality,
    PARITY: parity,
  });

  expect(result.exitCode).toBe(output === null ? 1 : 0);
  expect(outputs).toBe(output ?? "");
});

test.each([
  ["a merge", false],
  ["a multi-commit push", true],
])("whitespace check covers committed changes in %s", (_name, push) => {
  const step = ci.jobs.checks.steps.find(
    (entry) => entry.name === "Whitespace check",
  );

  withMerge(({ base, cwd, git }) => {
    if (push) git("commit", "-q", "--allow-empty", "-m", "Later commit");
    const { result } = runStep(step, { PUSH_BEFORE: push ? base : "" }, cwd);
    expect(result.success).toBe(false);
    expect(result.stdout.toString()).toContain("trailing whitespace");
  });
});
