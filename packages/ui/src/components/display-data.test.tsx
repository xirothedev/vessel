import { describe, expect, test } from "bun:test";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Alert, Callout } from "./alert";
import { Badge } from "./badge";
import { Breadcrumb } from "./breadcrumb";
import { DataTable } from "./data-table";
import { getPageWindow, Pagination } from "./pagination";
import { STATUS, StatusIconLabel, type StatusKind } from "./status-icon-label";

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
