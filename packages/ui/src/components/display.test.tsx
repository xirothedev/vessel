import { describe, expect, test } from "bun:test";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Alert, Callout } from "./alert";
import { Badge } from "./badge";
import { Breadcrumb } from "./breadcrumb";
import { CitationChip } from "./citation-chip";
import { CodeBlock } from "./code-block";
import { DataTable } from "./data-table";
import { DiffViewer, parseUnifiedDiff } from "./diff-viewer";
import { EmptyState } from "./empty-state";
import { ErrorState } from "./error-state";
import { getPageWindow, Pagination } from "./pagination";
import { ProvenanceBadge } from "./provenance-badge";
import { RouteEditor } from "./route-editor";
import { Skeleton } from "./skeleton";
import { STATUS, StatusIconLabel, type StatusKind } from "./status-icon-label";
import { Tooltip } from "./tooltip";

describe("Badge and StatusIconLabel", () => {
  test("Badge maps every tone to token utilities with a forced-colors border", () => {
    for (const tone of [
      "accent",
      "success",
      "warning",
      "danger",
      "info",
      "citation",
      "provenance",
    ] as const) {
      const { unmount } = render(<Badge tone={tone}>{tone}</Badge>);
      expect(screen.getByText(tone)).toHaveClass(
        `text-${tone}`,
        `bg-${tone}-subtle`,
        "forced-colors:border-line",
      );
      unmount();
    }
  });

  test("status is always icon plus visible text", () => {
    for (const status of Object.keys(STATUS) as StatusKind[]) {
      const { container, unmount } = render(
        <StatusIconLabel status={status} label={`State ${status}`} />,
      );
      expect(screen.getByText(`State ${status}`)).toBeInTheDocument();
      expect(container.querySelector("svg[aria-hidden='true']")).not.toBeNull();
      unmount();
    }
  });

  test("running status spins and respects reduced motion", () => {
    const { container } = render(
      <StatusIconLabel status="running" label="Running" />,
    );
    expect(container.querySelector("svg")).toHaveClass(
      "animate-spin",
      "motion-reduce:animate-none",
    );
  });
});

describe("Alert", () => {
  test("danger uses role=alert; other tones use role=status", () => {
    const { rerender } = render(<Alert tone="danger" title="Failed" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Failed");
    rerender(
      <Callout tone="warning" title="Careful">
        Check the version.
      </Callout>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Check the version.");
  });
});

describe("DataTable", () => {
  const rows = [
    { id: "a", name: "react", version: "19.3.1" },
    { id: "b", name: "next", version: "16.5.3" },
  ];
  const columns = [
    {
      id: "name",
      header: "Library",
      cell: (row: (typeof rows)[number]) => row.name,
    },
    {
      id: "version",
      header: "Version",
      cell: (row: (typeof rows)[number]) => row.version,
      mono: true,
      align: "end" as const,
    },
  ];

  test("renders a captioned, scrollable, focusable table with column headers", () => {
    render(
      <DataTable
        caption="Libraries"
        columns={columns}
        rows={rows}
        getRowId={(row) => row.id}
      />,
    );
    const region = screen.getByRole("region", { name: "Libraries" });
    expect(region).toHaveClass("overflow-x-auto");
    expect(region).toHaveAttribute("tabindex", "0");
    expect(screen.getAllByRole("columnheader")).toHaveLength(2);
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.getByText("19.3.1")).toHaveClass("font-mono");
  });

  test("renders the empty slot instead of an empty table", () => {
    render(
      <DataTable
        caption="Libraries"
        columns={columns}
        rows={[]}
        getRowId={(r) => r.id}
        empty={<p>Nothing here.</p>}
      />,
    );
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText("Nothing here.")).toBeInTheDocument();
  });
});

describe("Pagination and Breadcrumb", () => {
  test("getPageWindow keeps first, last, and neighbours with gaps", () => {
    expect(getPageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(getPageWindow(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
    expect(getPageWindow(1, 1)).toEqual([1]);
  });

  test("marks the current page, disables edges, and reports changes", async () => {
    const pages: number[] = [];
    render(
      <Pagination
        page={1}
        pageCount={3}
        label="Results pages"
        previousLabel="Previous page"
        nextLabel="Next page"
        pageLabel={(p) => `Page ${p}`}
        onPageChange={(p) => pages.push(p)}
      />,
    );
    expect(
      screen.getByRole("navigation", { name: "Results pages" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Page 1" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(
      screen.getByRole("button", { name: "Previous page" }),
    ).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(pages).toEqual([2]);
  });

  test("renders links when getHref is set", () => {
    render(
      <Pagination
        page={2}
        pageCount={3}
        label="Pages"
        previousLabel="Prev"
        nextLabel="Next"
        pageLabel={(p) => `Page ${p}`}
        getHref={(p) => `?page=${p}`}
      />,
    );
    expect(screen.getByRole("link", { name: "Page 3" })).toHaveAttribute(
      "href",
      "?page=3",
    );
  });

  test("Breadcrumb links ancestors and marks the current page", () => {
    render(
      <Breadcrumb
        label="Breadcrumb"
        items={[
          { label: "Libraries", href: "/libraries" },
          { label: "npm", href: "/libraries/npm" },
          { label: "react" },
        ]}
      />,
    );
    expect(screen.getByRole("link", { name: "Libraries" })).toHaveAttribute(
      "href",
      "/libraries",
    );
    expect(screen.getByText("react")).toHaveAttribute("aria-current", "page");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });
});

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
