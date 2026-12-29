import { describe, expect, test } from "bun:test";
import { cn } from "./cn";
import { isImeSafeEnter } from "./ime";

describe("isImeSafeEnter", () => {
  test("accepts a plain Enter", () => {
    expect(isImeSafeEnter({ key: "Enter" })).toBe(true);
  });
  test("rejects Enter during composition", () => {
    expect(isImeSafeEnter({ key: "Enter", isComposing: true })).toBe(false);
    expect(
      isImeSafeEnter({ key: "Enter", nativeEvent: { isComposing: true } }),
    ).toBe(false);
    expect(isImeSafeEnter({ key: "Enter", keyCode: 229 })).toBe(false);
  });
  test("rejects other keys", () => {
    expect(isImeSafeEnter({ key: "a" })).toBe(false);
  });
});

describe("cn", () => {
  test("merges conflicting Tailwind utilities, last wins", () => {
    expect(cn("px-2 text-fg", false, "px-4")).toBe("text-fg px-4");
  });
});
