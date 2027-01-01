// One-time CI repair. Generate a fresh report with `blood lint --json` first.
// Usage: bun scripts/fix-blood-borrows.js REPORT.json --check|--write
const [reportPath, mode] = process.argv.slice(2);
if (!reportPath || !["--check", "--write"].includes(mode)) {
  throw new Error("Usage: fix-blood-borrows.js REPORT.json --check|--write");
}

const expected = {
  "packages/core/surface.blood": 2,
  "packages/resolver/composition_tests.blood": 2,
  "packages/resolver/composition_parse.blood": 1,
  "packages/resolver/composition_validation.blood": 8,
  "packages/resolver/contract.blood": 11,
  "packages/resolver/composition_resolve.blood": 13,
  "apps/mcp/contract.blood": 1,
};
const report = await Bun.file(reportPath).json();
const groups = new Map();
for (const finding of report.findings) {
  if (finding.rule !== "needless_clone") continue;
  const path = finding.span?.file;
  if (!Object.hasOwn(expected, path))
    throw new Error(`Unexpected diagnostic: ${path}`);
  const spans = groups.get(path) ?? [];
  spans.push(finding.span);
  groups.set(path, spans);
}

// Validate every byte span before writing any file. An old report fails closed.
const edits = [];
for (const [path, count] of Object.entries(expected)) {
  const spans = groups.get(path) ?? [];
  if (spans.length !== count)
    throw new Error(`${path}: expected ${count}, found ${spans.length}`);
  let bytes = new Uint8Array(await Bun.file(path).arrayBuffer());
  let boundary = bytes.length;
  for (const span of spans.toSorted((a, b) => b.byte_lo - a.byte_lo)) {
    const { byte_lo: lo, byte_hi: hi, snippet } = span;
    if (
      hi > boundary ||
      new TextDecoder().decode(bytes.slice(lo, hi)) !== snippet
    ) {
      throw new Error(
        `${path}:${span.line}: stale or overlapping diagnostic span`,
      );
    }
    if (!snippet.endsWith(".clone()"))
      throw new Error(`${path}: unexpected expression ${snippet}`);
    const suffix = new TextEncoder().encode(".clone()").length;
    const next = new Uint8Array(bytes.length - suffix);
    next.set(bytes.slice(0, hi - suffix));
    next.set(bytes.slice(hi), hi - suffix);
    bytes = next;
    boundary = lo;
  }
  edits.push({ path, count, bytes });
}
for (const { path, count, bytes } of edits) {
  console.log(
    `${mode === "--write" ? "Fix" : "Would fix"} ${path}: ${count} borrowed copies`,
  );
  if (mode === "--write") await Bun.write(path, bytes);
}
