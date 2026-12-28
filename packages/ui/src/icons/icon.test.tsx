import { describe, expect, test } from "bun:test";
import { render } from "@testing-library/react";
import { Icon } from "./icon";
import { ICON } from "./registry";
import { RICH_ICON, RichIcon } from "./rich-icon";

describe("Icon", () => {
  test("is hidden from assistive tech and not focusable", () => {
    const { container } = render(<Icon icon={ICON.search} />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
  });

  test("applies size variants and merges class names", () => {
    const { container } = render(
      <Icon icon={ICON.search} size="lg" className="text-accent" />,
    );
    const svg = container.querySelector("svg");
    expect(svg).toHaveClass("size-5", "text-accent");
  });

  test("spin respects reduced motion", () => {
    const { container } = render(<Icon icon={ICON.statusRunning} spin />);
    expect(container.querySelector("svg")).toHaveClass(
      "animate-spin",
      "motion-reduce:animate-none",
    );
  });
});

describe("RichIcon", () => {
  test("renders duotone, hidden, and not focusable", () => {
    const { container } = render(<RichIcon icon={RICH_ICON.empty} />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
    expect(container.querySelector("path[opacity]")).not.toBeNull();
  });
});
