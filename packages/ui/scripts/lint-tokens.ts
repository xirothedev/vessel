/**
 * Token ratchet. Raw colors, arbitrary size literals, and inline styles are
 * banned outside tokens.css. The baseline is zero and may only go down.
 */
import { listFiles, report, scanLines, sourceRoots } from "./scan";
import baseline from "./lint-tokens-baseline.json";

export const TOKEN_RULES = [
  { rule: "raw-hex", pattern: /#[0-9a-fA-F]{3,8}\b(?![-\w])/ },
  {
    rule: "raw-color-function",
    pattern: /\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/,
  },
  {
    rule: "arbitrary-size",
    pattern: /\[-?\d*\.?\d+(?:px|rem|em|vh|vw|dvh|%)\]/,
  },
  { rule: "arbitrary-color", pattern: /-\[(?:#|rgb|hsl|oklch)/ },
  { rule: "inline-style", pattern: /style=\{\{/ },
] as const;

const files = sourceRoots()
  .flatMap((root) => listFiles(root, [".ts", ".tsx", ".css"]))
  .filter((file) => !/\.test\.tsx?$/.test(file));

const findings = scanLines(files, TOKEN_RULES);
report("lint:tokens", findings);

if (findings.length > baseline.count) {
  console.error(
    `lint:tokens failed: ${findings.length} finding(s) exceed baseline ${baseline.count}.`,
  );
  process.exit(1);
}
if (findings.length < baseline.count) {
  console.error(
    "lint:tokens: lower baseline in scripts/lint-tokens-baseline.json.",
  );
  process.exit(1);
}
