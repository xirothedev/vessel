// One-time merge repair: keep the published API branch's audited queue controls,
// explicit worker fixtures, and additive auth migrations (10/11). Main's older
// versions are already subsumed; preserve every non-conflicting main change.
// Usage during this merge: bun scripts/resolve-main-conflicts.js --check|--write
const mode = process.argv[2];
if (!["--check", "--write"].includes(mode))
  throw new Error("Expected --check or --write");
const expected = {
  "apps/worker/controls.blood": 7,
  "apps/worker/ingest_exec.blood": 5,
  "apps/worker/pg_runtime_tests.blood": 2,
  "apps/worker/retrieval_e2e_tests.blood": 1,
  "apps/worker/runtime_tests.blood": 1,
  "apps/worker/stage2_isolation_tests.blood": 1,
  "apps/worker/stage2_tests.blood": 2,
  "packages/store/backup/pg_backup_tests.blood": 1,
  "packages/store/pg/migrate.blood": 1,
  "packages/store/pg/pg_tests.blood": 4,
  "packages/store/pg/queue.blood": 4,
  "packages/store/pg/queue_control.blood": 2,
  "packages/store/schema/registry.blood": 3,
  "packages/store/sqlite/ddl.blood": 1,
  "packages/store/sqlite/queue.blood": 4,
  "packages/store/sqlite/queue_control.blood": 2,
  "packages/store/sqlite/sqlite_tests.blood": 1,
  "packages/store/testing/contract_jobs.blood": 1,
};
const edits = [];
for (const [path, count] of Object.entries(expected)) {
  const source = await Bun.file(path).text();
  const conflict =
    /^<<<<<<< HEAD\n([\s\S]*?)^=======\n[\s\S]*?^>>>>>>> origin\/main\n/gm;
  const found = [...source.matchAll(conflict)].length;
  if (found !== count)
    throw new Error(`${path}: expected ${count} conflicts, found ${found}`);
  const content = source.replace(conflict, "$1");
  if (/^(?:<<<<<<<|=======|>>>>>>>)/m.test(content))
    throw new Error(`${path}: unresolved marker`);
  edits.push({ path, count, content });
}
for (const { path, count, content } of edits) {
  console.log(
    `${mode === "--write" ? "Resolve" : "Would resolve"} ${path}: ${count} hunks`,
  );
  if (mode === "--write") await Bun.write(path, content);
}
