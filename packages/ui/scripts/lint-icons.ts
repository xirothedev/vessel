/** Icon gate: registry-only lucide, Phosphor only in RichIcon, no glyph icons. */
import { readFileSync } from "node:fs";
import { join, relative } from "node:path";
import {
  listFiles,
  repoRoot,
  report,
  scanLines,
  sourceRoots,
  type Finding,
} from "./scan";

const uiSrc = join(repoRoot, "packages", "ui", "src");
const files = sourceRoots()
  .flatMap((root) => listFiles(root, [".ts", ".tsx"]))
  .filter((file) => !/\.test\.tsx?$/.test(file));

const findings: Finding[] = [];

// Value imports of lucide-react: registry only. Apps may not import it at all.
const lucideImport = /from\s+["']lucide-react["']/;
const typeOnlyImport = /import\s+type\b/;
const phosphorImport = /from\s+["']@phosphor-icons\/react(?:\/\w+)?["']/;

for (const file of files) {
  const rel = relative(repoRoot, file);
  const inUi = file.startsWith(uiSrc);
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((text, index) => {
    const at = (rule: string) =>
      findings.push({ file: rel, line: index + 1, rule, text: text.trim() });
    const joined = text;
    if (lucideImport.test(joined)) {
      const allowed =
        inUi &&
        (rel.endsWith("icons/registry.ts") || typeOnlyImport.test(joined));
      if (!allowed) at("lucide-outside-registry");
    }
    if (phosphorImport.test(joined)) {
      const allowed =
        inUi &&
        (rel.endsWith("icons/rich-icon.tsx") || typeOnlyImport.test(joined));
      if (!allowed) at("phosphor-outside-rich-icon");
    }
  });
}

// Unicode glyphs and emoji must not stand in for icons.
const glyph =
  /[\u2190-\u21FF\u2300-\u23FF\u2600-\u27BF\u2B00-\u2BFF\uFF00-\uFFEF\u{1F000}-\u{1FAFF}]/u;
findings.push(...scanLines(files, [{ rule: "glyph-icon", pattern: glyph }]));

// Icon components must stay decorative.
for (const name of ["icon.tsx", "rich-icon.tsx"]) {
  const source = readFileSync(join(uiSrc, "icons", name), "utf8");
  for (const attr of ['aria-hidden="true"', 'focusable="false"']) {
    if (!source.includes(attr)) {
      findings.push({
        file: `packages/ui/src/icons/${name}`,
        line: 1,
        rule: "icon-missing-attr",
        text: attr,
      });
    }
  }
}

report("lint:icons", findings);
if (findings.length > 0) process.exit(1);
