import { describe, expect, test } from "bun:test";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { Button } from "./button";
import { CommandPalette } from "./command-palette";
import { ConfirmDialog } from "./confirm-dialog";
import { Sheet } from "./sheet";
import { SkipLink } from "./skip-link";
import { ToastProvider, useToast } from "./toast";

function ConfirmHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open confirm</Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Remove item"
        confirmLabel="Remove"
        cancelLabel="Cancel"
        closeLabel="Close"
        onConfirm={() => setOpen(false)}
      />
    </>
  );
}

function PaletteHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open palette</Button>
      <CommandPalette
        open={open}
        onOpenChange={setOpen}
        label="Palette"
        placeholder="Search"
        emptyLabel="None"
        groups={[]}
      />
    </>
  );
}

function SheetHarness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open sheet</Button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="Menu"
        closeLabel="Close"
      />
    </>
  );
}

describe("focus return for controlled overlays without a trigger", () => {
  const cases = [
    ["ConfirmDialog", <ConfirmHarness key="c" />, "Open confirm", "dialog"],
    ["CommandPalette", <PaletteHarness key="p" />, "Open palette", "dialog"],
    ["Sheet", <SheetHarness key="s" />, "Open sheet", "dialog"],
  ] as const;

  for (const [name, harness, opener, role] of cases) {
    test(`${name} returns focus to the opener on Escape`, async () => {
      render(harness);
      const button = screen.getByRole("button", { name: opener });
      await userEvent.click(button);
      expect(screen.getByRole(role)).toBeInTheDocument();
      expect(button).not.toHaveFocus();
      await userEvent.keyboard("{Escape}");
      expect(screen.queryByRole(role)).toBeNull();
      expect(button).toHaveFocus();
    });
  }

  test("ConfirmDialog returns focus after the Cancel button too", async () => {
    render(<ConfirmHarness />);
    const button = screen.getByRole("button", { name: "Open confirm" });
    await userEvent.click(button);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(button).toHaveFocus();
  });
});

describe("SkipLink", () => {
  test("is the first tab stop and targets the main landmark", async () => {
    render(
      <>
        <SkipLink href="#main-content" label="Skip to main content" />
        <button type="button">Other</button>
        <main id="main-content" />
      </>,
    );
    await userEvent.tab();
    const link = screen.getByRole("link", { name: "Skip to main content" });
    expect(link).toHaveFocus();
    expect(link).toHaveAttribute("href", "#main-content");
    expect(link).toHaveClass("sr-only", "focus:not-sr-only");
  });
});

describe("Toast region ARIA", () => {
  function Trigger() {
    const { toast } = useToast();
    return (
      <Button onClick={() => toast({ title: "Saved", duration: 0 })}>
        Notify
      </Button>
    );
  }

  test("the live region is a div and axe finds no role or name violations", async () => {
    const { container } = render(
      <ToastProvider dismissLabel="Dismiss" regionLabel="Notifications">
        <Trigger />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Notify" }));
    const region = screen.getByRole("status", { name: "Notifications" });
    expect(region.tagName).toBe("DIV");
    expect(region.querySelector("ol > li")).not.toBeNull();
    const results = await axe.run(container, {
      runOnly: [
        "aria-allowed-role",
        "aria-allowed-attr",
        "aria-valid-attr-value",
        "button-name",
        "list",
        "listitem",
      ],
    });
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
