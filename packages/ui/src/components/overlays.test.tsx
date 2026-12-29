import { describe, expect, test } from "bun:test";
import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "./button";
import { CommandPalette } from "./command-palette";
import { ConfirmDialog } from "./confirm-dialog";
import { Dialog } from "./dialog";
import { Popover } from "./popover";
import { Sheet } from "./sheet";
import { Tabs } from "./tabs";
import { ToastProvider, useToast } from "./toast";

describe("Dialog and Sheet", () => {
  test("Dialog has a name, a labelled close button, and returns focus to the trigger", async () => {
    render(
      <Dialog
        title="Edit source"
        description="Change the locator."
        closeLabel="Close"
        trigger={<Button>Open</Button>}
      >
        <p>Body</p>
      </Dialog>,
    );
    const trigger = screen.getByRole("button", { name: "Open" });
    await userEvent.click(trigger);
    expect(
      screen.getByRole("dialog", { name: "Edit source" }),
    ).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(trigger).toHaveFocus();
  });

  test("Sheet opens from the chosen side", async () => {
    render(
      <Sheet
        open
        side="left"
        title="Navigation"
        closeLabel="Close"
        onOpenChange={() => {}}
      />,
    );
    expect(screen.getByRole("dialog", { name: "Navigation" })).toHaveClass(
      "left-0",
    );
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });
});

describe("ConfirmDialog", () => {
  function Harness({ onConfirm }: { onConfirm: (reason: string) => void }) {
    const [open, setOpen] = useState(true);
    return (
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Remove library"
        confirmLabel="Remove"
        cancelLabel="Cancel"
        closeLabel="Close"
        reasonLabel="Reason"
        onConfirm={onConfirm}
      />
    );
  }

  test("requires a reason before confirm", async () => {
    const reasons: string[] = [];
    render(<Harness onConfirm={(reason) => reasons.push(reason)} />);
    const confirm = screen.getByRole("button", { name: "Remove" });
    expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Reason"), "  Cleanup  ");
    expect(confirm).toBeEnabled();
    await userEvent.click(confirm);
    expect(reasons).toEqual(["Cleanup"]);
  });
});

describe("Tabs", () => {
  test("renders a named tablist and moves with arrow keys", async () => {
    render(
      <Tabs
        label="Library views"
        items={[
          { value: "docs", label: "Docs", content: <p>Docs panel</p> },
          {
            value: "upgrades",
            label: "Upgrades",
            content: <p>Upgrades panel</p>,
          },
        ]}
      />,
    );
    expect(
      screen.getByRole("tablist", { name: "Library views" }),
    ).toBeInTheDocument();
    await userEvent.tab();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Upgrades" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Upgrades panel");
  });
});

describe("Popover", () => {
  test("opens from its trigger with the keyboard", async () => {
    render(
      <Popover trigger={<Button>Details</Button>}>
        <p>Popover body</p>
      </Popover>,
    );
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByText("Popover body")).toBeInTheDocument();
  });
});

describe("CommandPalette", () => {
  test("filters items, selects with Enter, and closes", async () => {
    const picked: string[] = [];
    const closed: boolean[] = [];
    render(
      <CommandPalette
        open
        onOpenChange={(next) => closed.push(next)}
        label="Command palette"
        placeholder="Search commands"
        emptyLabel="No results."
        groups={[
          {
            heading: "Go to",
            items: [
              {
                id: "libraries",
                label: "Libraries",
                onSelect: () => picked.push("libraries"),
              },
              {
                id: "sources",
                label: "Sources",
                onSelect: () => picked.push("sources"),
              },
            ],
          },
        ]}
      />,
    );
    expect(
      screen.getByRole("dialog", { name: "Command palette" }),
    ).toBeInTheDocument();
    await userEvent.type(screen.getByRole("combobox"), "sour");
    expect(screen.queryByText("Libraries")).toBeNull();
    await userEvent.keyboard("{Enter}");
    expect(picked).toEqual(["sources"]);
    expect(closed).toContain(false);
  });

  test("shows the empty label when nothing matches", async () => {
    render(
      <CommandPalette
        open
        onOpenChange={() => {}}
        label="Palette"
        placeholder="Search"
        emptyLabel="No results."
        groups={[]}
      />,
    );
    expect(await screen.findByText("No results.")).toBeInTheDocument();
  });
});

describe("Toast", () => {
  function Trigger() {
    const { toast } = useToast();
    return (
      <Button
        onClick={() =>
          toast({
            title: "Saved",
            code: "source_saved",
            requestId: "req_1",
            duration: 0,
          })
        }
      >
        Notify
      </Button>
    );
  }

  test("announces plain text in a polite status region with code and request ID", async () => {
    render(
      <ToastProvider
        dismissLabel="Dismiss notification"
        regionLabel="Notifications"
      >
        <Trigger />
      </ToastProvider>,
    );
    const region = screen.getByRole("status", { name: "Notifications" });
    expect(region).toHaveAttribute("aria-live", "polite");
    await userEvent.click(screen.getByRole("button", { name: "Notify" }));
    expect(region).toHaveTextContent("Saved");
    expect(region).toHaveTextContent("source_saved");
    expect(region).toHaveTextContent("req_1");
    expect(region.querySelectorAll("svg[aria-hidden='true']").length).toBe(1);
    await userEvent.click(
      screen.getByRole("button", { name: "Dismiss notification" }),
    );
    expect(region).not.toHaveTextContent("Saved");
  });

  test("auto-dismisses after the duration", async () => {
    function Quick() {
      const { toast } = useToast();
      return (
        <Button onClick={() => toast({ title: "Quick", duration: 20 })}>
          Go
        </Button>
      );
    }
    render(
      <ToastProvider dismissLabel="Dismiss" regionLabel="Notifications">
        <Quick />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Go" }));
    await waitFor(() =>
      expect(
        screen.getByRole("status", { name: "Notifications" }),
      ).not.toHaveTextContent("Quick"),
    );
  });
});
