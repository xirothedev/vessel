import { describe, expect, test } from "bun:test";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CitationChip } from "./citation-chip";
import { CodeBlock } from "./code-block";
import { DiffViewer, parseUnifiedDiff } from "./diff-viewer";
import { EmptyState } from "./empty-state";
import { ErrorState } from "./error-state";
import { ProvenanceBadge } from "./provenance-badge";
import { RouteEditor } from "./route-editor";
import { Skeleton } from "./skeleton";
import { Tooltip } from "./tooltip";

describe("evidence components", () => {
  test("CitationChip links to the exact target and copies the ID", async () => {
    await userEvent.setup();
    const copied: string[] = [];
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (text: string) => void copied.push(text) },
    });
    render(
      <CitationChip
        citationId="cit_123"
        label="Migration guide"
        href="/s/1#a"
        copyLabel="Copy citation ID"
        copiedLabel="Citation ID copied."
      />,
    );
    expect(
      screen.getByRole("link", { name: "Migration guide" }),
    ).toHaveAttribute("href", "/s/1#a");
    await userEvent.click(
      screen.getByRole("button", { name: "Copy citation ID" }),
    );
    expect(copied).toEqual(["cit_123"]);
    expect(await screen.findByText("Citation ID copied.")).toBeInTheDocument();
  });

  test("ProvenanceBadge shows label and monospace value with an icon", () => {
    const { container } = render(
      <ProvenanceBadge kind="commit" label="Commit" value="b62bc20" />,
    );
    expect(screen.getByText("b62bc20")).toHaveClass("font-mono");
    expect(container.querySelector("svg[aria-hidden='true']")).not.toBeNull();
  });

  test("CodeBlock is a focusable scroll region with a labelled copy button", () => {
    render(
      <CodeBlock
        code="bun add @vessel/ui"
        title="shell"
        copyLabel="Copy code"
        copiedLabel="Copied."
      />,
    );
    expect(
      screen.getByRole("button", { name: "Copy code" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("bun add @vessel/ui").closest("pre"),
    ).toHaveAttribute("tabindex", "0");
  });

  test("parseUnifiedDiff classifies lines and drops file headers", () => {
    const lines = parseUnifiedDiff(
      "--- a/x\n+++ b/x\n@@ -1 +1 @@\n-old\n+new\n same",
    );
    expect(lines.map((l) => l.kind)).toEqual([
      "hunk",
      "remove",
      "add",
      "context",
    ]);
    expect(lines[2]?.text).toBe("new");
  });

  test("DiffViewer gives added and removed lines a text label, not color alone", () => {
    render(
      <DiffViewer
        label="Plan diff"
        diff={"-old\n+new"}
        kindLabels={{ add: "Added", remove: "Removed" }}
      />,
    );
    const region = screen.getByRole("region", { name: "Plan diff" });
    expect(within(region).getByText("Added")).toHaveClass("sr-only");
    expect(within(region).getByText("Removed")).toHaveClass("sr-only");
  });
});

describe("state components", () => {
  test("ErrorState announces code and request ID in plain text", () => {
    render(
      <ErrorState
        title="Source check failed"
        description="Check the URL and try again."
        code="source_unreachable"
        requestId="req_9"
        codeLabel="Code"
        requestIdLabel="Request ID"
        action={<button type="button">Retry</button>}
      />,
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveAttribute("aria-live", "assertive");
    expect(alert).toHaveTextContent("source_unreachable");
    expect(alert).toHaveTextContent("req_9");
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  test("EmptyState renders title, copy, and action", () => {
    render(
      <EmptyState
        title="No sources"
        description="Add a source."
        action={<button type="button">Add source</button>}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "No sources" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Add source" }),
    ).toBeInTheDocument();
  });

  test("Skeleton is hidden from assistive tech and stops under reduced motion", () => {
    const { container } = render(<Skeleton className="h-4 w-full" />);
    expect(container.firstChild).toHaveAttribute("aria-hidden", "true");
    expect(container.firstChild).toHaveClass("motion-reduce:animate-none");
  });
});

describe("RouteEditor and Tooltip", () => {
  test("submits natively and offers cancel", async () => {
    const events: string[] = [];
    render(
      <RouteEditor
        title="New source"
        onSubmit={(event) => {
          event.preventDefault();
          events.push("submit");
        }}
        onCancel={() => events.push("cancel")}
        submitLabel="Save source"
        cancelLabel="Cancel"
      >
        <input aria-label="Locator" />
      </RouteEditor>,
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "New source" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.type(screen.getByLabelText("Locator"), "{Enter}");
    expect(events).toEqual(["cancel", "submit"]);
  });

  test("Tooltip shows on keyboard focus", async () => {
    render(
      <Tooltip content="Copies the ID">
        <button type="button">Copy</button>
      </Tooltip>,
    );
    await userEvent.tab();
    expect(
      (await screen.findAllByText("Copies the ID")).length,
    ).toBeGreaterThan(0);
  });
});
