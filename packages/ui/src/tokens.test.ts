import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "tailwindcss";

const css = readFileSync(join(import.meta.dir, "..", "tokens.css"), "utf8");

type Pair = [light: string, dark: string];

/** Reads `--name: light-dark(#a, #b)` roles from the root block. */
function readRoles(): Map<string, Pair> {
  const roles = new Map<string, Pair>();
  const pattern =
    /^\s*--([\w-]+):\s*light-dark\((#\w+|rgb\([^)]*\)),\s*(#\w+|rgb\([^)]*\))\);$/gm;
  for (const match of css.matchAll(pattern)) {
    roles.set(match[1]!, [match[2]!, match[3]!]);
  }
  return roles;
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel(n >> 16) +
    0.7152 * channel((n >> 8) & 255) +
    0.0722 * channel(n & 255)
  );
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const roles = readRoles();
const modes = [
  ["light", 0],
  ["dark", 1],
] as const;

function color(name: string, mode: 0 | 1): string {
  const pair = roles.get(name);
  if (!pair) throw new Error(`missing token --${name}`);
  return pair[mode];
}

describe("semantic tokens", () => {
  test("every role defines a light and dark hex value", () => {
    expect(roles.size).toBeGreaterThan(30);
    for (const [name, pair] of roles) {
      if (name === "scrim") continue;
      for (const value of pair) expect(value, name).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  test("every @theme color maps to a defined role", () => {
    const mapped = [
      ...css.matchAll(/--color-[\w-]+:\s*var\(--([\w-]+)\)/g),
    ].map((m) => m[1]!);
    expect(mapped.length).toBeGreaterThan(30);
    for (const name of mapped) expect(roles.has(name), name).toBe(true);
  });

  test("every role is mapped to a Tailwind color and overridden for forced colors", () => {
    const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
    for (const name of roles.keys()) {
      expect(css, name).toContain(`var(--${name})`);
      expect(forced, name).toContain(`--${name}:`);
    }
  });
});

describe("WCAG 2.2 AA contrast", () => {
  const surfaces = ["background", "surface", "raised", "overlay"];
  const text = ["fg", "fg-secondary", "fg-muted", "accent"];
  const tones = [
    "success",
    "warning",
    "danger",
    "info",
    "citation",
    "provenance",
  ];

  for (const [mode, index] of modes) {
    test(`${mode}: body text and accent on every surface is at least 4.5:1`, () => {
      for (const surface of surfaces) {
        for (const fg of text) {
          expect(
            contrast(color(fg, index), color(surface, index)),
            `${fg} on ${surface}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }
    });

    test(`${mode}: tone text on its subtle background and on surfaces is at least 4.5:1`, () => {
      for (const tone of tones) {
        expect(
          contrast(color(tone, index), color(`${tone}-subtle`, index)),
          tone,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrast(color(tone, index), color("surface", index)),
          tone,
        ).toBeGreaterThanOrEqual(4.5);
      }
      expect(
        contrast(color("accent", index), color("accent-subtle", index)),
      ).toBeGreaterThanOrEqual(4.5);
    });

    test(`${mode}: button text, focus ring, and control borders meet contrast`, () => {
      expect(
        contrast(color("accent-fg", index), color("accent", index)),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(color("background", index), color("danger", index)),
      ).toBeGreaterThanOrEqual(4.5);
      for (const surface of surfaces) {
        expect(
          contrast(color("focus", index), color(surface, index)),
          surface,
        ).toBeGreaterThanOrEqual(3);
        expect(
          contrast(color("line-strong", index), color(surface, index)),
          surface,
        ).toBeGreaterThanOrEqual(3);
      }
    });

    test(`${mode}: code syntax colors on raised are at least 4.5:1`, () => {
      const syntax = [...roles.keys()].filter((name) =>
        name.startsWith("syntax-"),
      );
      expect(syntax.length).toBe(8);
      for (const name of syntax) {
        expect(
          contrast(color(name, index), color("raised", index)),
          name,
        ).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});

describe("theme, motion, and compatibility fallbacks", () => {
  test("supports explicit light and dark plus system via color-scheme", () => {
    expect(css).toContain("color-scheme: light dark;");
    expect(css).toContain(':root[data-theme="light"]');
    expect(css).toContain(':root[data-theme="dark"]');
  });

  test("defines reduced-motion, forced-colors, scrollbar, and focus base styles", () => {
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("@media (forced-colors: active)");
    expect(css).toContain("scrollbar-color:");
    expect(css).toContain("scrollbar-width: thin;");
    expect(css).toContain(":focus-visible");
    expect(css).toContain("@layer base");
  });

  test("declares Geist and Geist Mono fonts", () => {
    expect(css).toContain("--font-geist-sans");
    expect(css).toContain("--font-geist-mono");
  });
});

describe("Tailwind v4 utility mapping", () => {
  test("token utilities compile to the mapped variables", async () => {
    const compiler = await compile(
      `@import "tailwindcss/theme";\n${css.replace(/@source[^;]*;/, "")}\n@tailwind utilities;`,
      {
        base: join(import.meta.dir, ".."),
        loadStylesheet: async (id, base) => {
          const path = require.resolve(
            id === "tailwindcss/theme" ? "tailwindcss/theme.css" : id,
            { paths: [base] },
          );
          return { path, base, content: readFileSync(path, "utf8") };
        },
      },
    );
    const output = compiler.build([
      "bg-surface",
      "text-fg-muted",
      "border-line",
      "text-syntax-keyword",
      "bg-citation-subtle",
      "min-h-touch",
      "rounded-md",
      "shadow-popover",
      "animate-skeleton",
      "font-mono",
      "user-invalid:border-danger",
      "pointer-coarse:min-h-touch",
    ]);
    expect(output).toContain("var(--surface)");
    expect(output).toContain("var(--fg-muted)");
    expect(output).toContain("var(--line)");
    expect(output).toContain("var(--syntax-keyword)");
    expect(output).toContain("var(--citation-subtle)");
    expect(output).toContain("2.75rem");
    expect(output).toContain("0 4px 16px -4px");
    expect(output).toContain("skeleton-pulse");
    expect(output).toContain("var(--font-geist-mono)");
    expect(output).toContain("user-invalid");
    expect(output).toContain("pointer: coarse");
  });
});
