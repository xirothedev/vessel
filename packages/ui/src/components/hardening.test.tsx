import { describe, expect, test } from "bun:test";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resolveAriaInvalid } from "../lib/aria";
import { Alert } from "./alert";
import { Badge } from "./badge";
import { Button } from "./button";
import { CitationChip } from "./citation-chip";
import { CodeBlock } from "./code-block";
import { DiffViewer } from "./diff-viewer";
import { ErrorState } from "./error-state";
import { FormField } from "./form-field";
import { Input } from "./input";
import { ProvenanceBadge } from "./provenance-badge";
import { Select } from "./select";
import { Skeleton } from "./skeleton";
import { Textarea } from "./textarea";

describe("aria-invalid resolution", () => {
  test("never coerces the string false to a truthy invalid state", () => {
    expect(resolveAriaInvalid(undefined, "false")).toBeUndefined();
    expect(resolveAriaInvalid(undefined, false)).toBeUndefined();
    expect(resolveAriaInvalid(false, undefined)).toBeUndefined();
    expect(resolveAriaInvalid(true, "false")).toBe(true);
    expect(resolveAriaInvalid(undefined, "true")).toBe("true");
    expect(resolveAriaInvalid(undefined, "spelling")).toBe("spelling");
  });

  test("controls with aria-invalid=false render no invalid attribute", () => {
    render(
      <>
        <Input aria-label="A" aria-invalid="false" />
        <Textarea aria-label="B" aria-invalid="false" />
        <Select aria-label="C" aria-invalid="false" options={[]} />
      </>,
    );
    for (const name of ["A", "B", "C"]) {
      expect(screen.getByLabelText(name)).not.toHaveAttribute("aria-invalid");
    }
  });

  test("FormField renders no alert node without an error", () => {
    render(<FormField label="Name">{(c) => <Input {...c} />}</FormField>);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.querySelector("[role='alert']")).toBeNull();
  });
});

describe("clipboard failure", () => {
  function setClipboard(value: unknown) {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value,
    });
  }

  test("CodeBlock announces failure when the clipboard rejects", async () => {
    setClipboard({
      writeText: async () => Promise.reject(new Error("denied")),
    });
    render(
      <CodeBlock
        code="x"
        copyLabel="Copy"
        copiedLabel="Copied."
        copyFailedLabel="Copy failed."
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(await screen.findByText("Copy failed.")).toBeInTheDocument();
    expect(screen.queryByText("Copied.")).toBeNull();
  });

  test("CitationChip announces failure when the clipboard is missing", async () => {
    setClipboard(undefined);
    render(
      <CitationChip
        citationId="c1"
        copyLabel="Copy ID"
        copiedLabel="Copied."
        copyFailedLabel="Copy failed."
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Copy ID" }));
    expect(await screen.findByText("Copy failed.")).toBeInTheDocument();
  });
});

describe("forced-colors and reduced-motion classes", () => {
  test("filled controls keep a visible border in forced colors", () => {
    render(
      <>
        <Button>Primary</Button>
        <Button variant="danger">Danger</Button>
      </>,
    );
    for (const name of ["Primary", "Danger"]) {
      expect(screen.getByRole("button", { name })).toHaveClass(
        "forced-colors:border",
        "forced-colors:border-line",
      );
    }
  });

  test("color-filled chips keep a border in forced colors", () => {
    const { container } = render(
      <>
        <Badge tone="success">ok</Badge>
        <CitationChip citationId="c1" />
        <ProvenanceBadge kind="source" label="Source" value="npm" />
      </>,
    );
    for (const el of container.querySelectorAll(
      "span.bg-success-subtle, span.bg-citation-subtle, span.bg-provenance-subtle",
    )) {
      expect(el.className).toContain("forced-colors:border");
    }
    expect(
      container.querySelectorAll("[class*='forced-colors:border-line']").length,
    ).toBe(3);
  });

  test("alerts and error states have a border that survives forced colors", () => {
    render(
      <>
        <Alert tone="warning" title="Careful" />
        <ErrorState
          title="Failed"
          code="e"
          codeLabel="Code"
          requestIdLabel="Request ID"
        />
      </>,
    );
    expect(screen.getByRole("status")).toHaveClass("border");
    expect(screen.getByRole("alert")).toHaveClass("border");
  });

  test("diff change does not depend on background color", () => {
    render(
      <DiffViewer
        label="Diff"
        diff={"-a\n+b"}
        kindLabels={{ add: "Added", remove: "Removed" }}
      />,
    );
    expect(screen.getByText("Added")).toBeInTheDocument();
    const marks = [
      ...document.querySelectorAll("li > span[aria-hidden='true']"),
    ].map((n) => n.textContent);
    expect(marks).toEqual(["-", "+"]);
  });

  test("motion is removed under reduced motion", () => {
    const { container } = render(<Skeleton />);
    expect(container.firstChild).toHaveClass("motion-reduce:animate-none");
  });
});
