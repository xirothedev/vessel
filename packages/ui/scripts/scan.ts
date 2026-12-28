import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export const repoRoot = join(import.meta.dir, "..", "..", "..");

const SKIP_DIRS = new Set(["node_modules", ".next", "dist", ".turbo"]);

/** Lists source files under `dir` that match one of `extensions`. */
export function listFiles(
  dir: string,
  extensions: readonly string[],
): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  return entries.flatMap((name) => {
    if (SKIP_DIRS.has(name)) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return listFiles(path, extensions);
    return extensions.some((ext) => name.endsWith(ext)) ? [path] : [];
  });
}

/** App and package source roots that consume or define UI. */
export function sourceRoots(): string[] {
  const apps = readdirSync(join(repoRoot, "apps")).map((name) =>
    join(repoRoot, "apps", name, "src"),
  );
  return [join(repoRoot, "packages", "ui", "src"), ...apps];
}

export type Finding = {
  file: string;
  line: number;
  rule: string;
  text: string;
};

export function scanLines(
  files: readonly string[],
  rules: readonly { rule: string; pattern: RegExp }[],
): Finding[] {
  return files.flatMap((file) =>
    readFileSync(file, "utf8")
      .split("\n")
      .flatMap((text, index) =>
        rules
          .filter(({ pattern }) => pattern.test(text))
          .map(({ rule }) => ({
            file: relative(repoRoot, file),
            line: index + 1,
            rule,
            text: text.trim(),
          })),
      ),
  );
}

export function report(name: string, findings: readonly Finding[]): void {
  for (const f of findings)
    console.error(`${f.file}:${f.line} [${f.rule}] ${f.text}`);
  console.error(`${name}: ${findings.length} finding(s)`);
}
