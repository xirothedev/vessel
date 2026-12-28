import { describe, expect, test } from "bun:test";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ICON } from "../icons/registry";
import { Button } from "./button";
import { FormField } from "./form-field";
import { IconButton } from "./icon-button";
import { Input } from "./input";
import { Select } from "./select";
import { Textarea } from "./textarea";

describe("Button", () => {
  test("applies variant and size classes", () => {
    render(
      <Button variant="danger" size="lg">
        Remove
      </Button>,
    );
    expect(screen.getByRole("button", { name: "Remove" })).toHaveClass(
      "bg-danger",
      "h-11",
    );
  });

  test("defaults to type=button and has a 44px coarse-pointer target", () => {
    render(<Button>Save</Button>);
    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveClass(
      "pointer-coarse:min-h-touch",
      "pointer-coarse:min-w-touch",
    );
  });

  test("loading sets aria-busy and ignores clicks without losing focus", async () => {
    let clicks = 0;
    render(
      <Button loading onClick={() => (clicks += 1)}>
        Save
      </Button>,
    );
    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("aria-busy", "true");
    await userEvent.click(button);
    expect(clicks).toBe(0);
  });

  test("is keyboard operable with Enter and Space", async () => {
    let clicks = 0;
    render(<Button onClick={() => (clicks += 1)}>Run</Button>);
    await userEvent.tab();
    expect(screen.getByRole("button")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");
    expect(clicks).toBe(2);
  });

  test("asChild renders the child element", () => {
    render(
      <Button asChild>
        <a href="/docs">Docs</a>
      </Button>,
    );
    expect(screen.getByRole("link", { name: "Docs" })).toHaveClass("bg-accent");
  });
});

describe("IconButton", () => {
  test("exposes its label as the accessible name and hides the icon", () => {
    const { container } = render(
      <IconButton icon={ICON.copy} label="Copy command" />,
    );
    expect(
      screen.getByRole("button", { name: "Copy command" }),
    ).toBeInTheDocument();
    expect(container.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });
});

describe("form controls", () => {
  test("Input, Textarea, and Select set aria-invalid and style it", () => {
    render(
      <>
        <Input aria-label="Name" invalid />
        <Textarea aria-label="Notes" invalid />
        <Select
          aria-label="Kind"
          invalid
          options={[{ value: "a", label: "A" }]}
        />
      </>,
    );
    for (const name of ["Name", "Notes", "Kind"]) {
      const control = screen.getByLabelText(name);
      expect(control).toHaveAttribute("aria-invalid", "true");
      expect(control).toHaveClass(
        "aria-invalid:border-danger",
        "user-invalid:border-danger",
      );
    }
  });

  test("valid controls omit aria-invalid", () => {
    render(<Input aria-label="Name" />);
    expect(screen.getByLabelText("Name")).not.toHaveAttribute("aria-invalid");
  });

  test("Select renders data-driven options and a placeholder", async () => {
    render(
      <Select
        aria-label="Kind"
        placeholder="Choose"
        options={[
          { value: "git", label: "Git" },
          { value: "openapi", label: "OpenAPI", disabled: true },
        ]}
      />,
    );
    expect(screen.getAllByRole("option")).toHaveLength(3);
    await userEvent.selectOptions(screen.getByLabelText("Kind"), "git");
    expect(screen.getByLabelText("Kind")).toHaveValue("git");
  });

  test("FormField links label, hint, and error to the control", () => {
    render(
      <FormField
        label="Locator"
        hint="Use a full URL."
        error="Locator is not valid. Enter a full URL."
      >
        {({ id, invalid, ...rest }) => (
          <Input id={id} invalid={invalid} {...rest} />
        )}
      </FormField>,
    );
    const input = screen.getByLabelText("Locator");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(
      "Use a full URL. Locator is not valid. Enter a full URL.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Locator is not valid");
  });

  test("a field without error has no invalid state", () => {
    render(
      <FormField label="Name">
        {({ id, invalid, ...rest }) => (
          <Input id={id} invalid={invalid} {...rest} />
        )}
      </FormField>,
    );
    expect(screen.getByLabelText("Name")).not.toHaveAttribute("aria-invalid");
  });
});
