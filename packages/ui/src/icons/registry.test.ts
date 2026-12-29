import { describe, expect, test } from "bun:test";
import { ICON, ICON_SHARED_KEYS } from "./registry";
import { RICH_ICON } from "./rich-icon";

function duplicateGroups(map: Record<string, unknown> = ICON): string[][] {
  const byIcon = new Map<unknown, string[]>();
  for (const key of Object.keys(map)) {
    byIcon.set(map[key], [...(byIcon.get(map[key]) ?? []), key]);
  }
  return [...byIcon.values()].filter((keys) => keys.length > 1);
}

describe("ICON registry", () => {
  test("every concept resolves to a renderable icon", () => {
    for (const [key, icon] of Object.entries(ICON)) {
      expect(icon, key).toBeTruthy();
    }
  });

  test("shared icons are recorded in ICON_SHARED_KEYS", () => {
    const recorded = ICON_SHARED_KEYS.map((group) =>
      [...group].sort().join("|"),
    ).sort();
    const found = duplicateGroups()
      .map((group) => [...group].sort().join("|"))
      .sort();
    expect(found).toEqual(recorded);
  });

  test("ICON_SHARED_KEYS lists only existing concepts that really share an icon", () => {
    for (const group of ICON_SHARED_KEYS) {
      expect(group.length).toBeGreaterThan(1);
      for (const key of group) expect(key in ICON, key).toBe(true);
      const icons = new Set(group.map((key) => ICON[key]));
      expect(icons.size, group.join()).toBe(1);
    }
  });

  test("the duplicate check flags an unrecorded shared icon", () => {
    const groups = duplicateGroups({
      search: ICON.search,
      find: ICON.search,
      add: ICON.add,
    });
    expect(groups).toEqual([["search", "find"]]);
    expect(ICON_SHARED_KEYS.flat() as string[]).not.toContain("find");
  });

  test("rich icon concepts are unique", () => {
    const values = Object.values(RICH_ICON);
    expect(new Set(values).size).toBe(values.length);
  });
});
