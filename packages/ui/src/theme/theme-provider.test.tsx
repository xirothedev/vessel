import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  THEME_STORAGE_KEY,
  ThemeProvider,
  themeInitScript,
  useTheme,
} from "./theme-provider";

function Picker() {
  const { preference, resolved, setPreference } = useTheme();
  return (
    <>
      <p>
        {preference}/{resolved}
      </p>
      <button type="button" onClick={() => setPreference("dark")}>
        Dark
      </button>
      <button type="button" onClick={() => setPreference("system")}>
        System
      </button>
    </>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});
afterEach(() => document.documentElement.removeAttribute("data-theme"));

describe("ThemeProvider", () => {
  test("defaults to System and leaves data-theme unset", () => {
    render(
      <ThemeProvider>
        <Picker />
      </ThemeProvider>,
    );
    expect(screen.getByText(/^system\//)).toBeInTheDocument();
    expect(document.documentElement).not.toHaveAttribute("data-theme");
  });

  test("sets, persists, and clears an explicit preference", async () => {
    render(
      <ThemeProvider>
        <Picker />
      </ThemeProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Dark" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(screen.getByText("dark/dark")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "System" }));
    expect(document.documentElement).not.toHaveAttribute("data-theme");
  });

  test("restores a stored preference", async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "light");
    render(
      <ThemeProvider>
        <Picker />
      </ThemeProvider>,
    );
    expect(await screen.findByText("light/light")).toBeInTheDocument();
  });

  test("the init script applies a stored explicit theme before paint", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    new Function(themeInitScript)();
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });

  test("useTheme throws outside the provider", () => {
    expect(() => render(<Picker />)).toThrow(
      "useTheme must be used inside ThemeProvider",
    );
  });
});

type MediaListener = () => void;

function mockSystemDark(initial: boolean) {
  const listeners = new Set<MediaListener>();
  let dark = initial;
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    media: query,
    get matches() {
      return query.includes("dark") ? dark : false;
    },
    addEventListener: (_: string, fn: MediaListener) => listeners.add(fn),
    removeEventListener: (_: string, fn: MediaListener) => listeners.delete(fn),
  })) as unknown as typeof window.matchMedia;
  return {
    set(next: boolean) {
      dark = next;
      listeners.forEach((fn) => fn());
    },
    restore() {
      window.matchMedia = original;
    },
  };
}

describe("ThemeProvider system resolution", () => {
  test("resolved is dark on first render when the system is dark", () => {
    const media = mockSystemDark(true);
    try {
      render(
        <ThemeProvider>
          <Picker />
        </ThemeProvider>,
      );
      expect(screen.getByText("system/dark")).toBeInTheDocument();
    } finally {
      media.restore();
    }
  });

  test("resolved follows system changes while the preference is System", async () => {
    const media = mockSystemDark(false);
    try {
      render(
        <ThemeProvider>
          <Picker />
        </ThemeProvider>,
      );
      expect(screen.getByText("system/light")).toBeInTheDocument();
      act(() => media.set(true));
      expect(screen.getByText("system/dark")).toBeInTheDocument();
    } finally {
      media.restore();
    }
  });

  test("an explicit preference wins over the system value", async () => {
    const media = mockSystemDark(true);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, "light");
      render(
        <ThemeProvider>
          <Picker />
        </ThemeProvider>,
      );
      expect(await screen.findByText("light/light")).toBeInTheDocument();
    } finally {
      media.restore();
    }
  });

  test("a stored explicit theme set by the init script survives the first render", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    document.documentElement.dataset.theme = "dark";
    render(
      <ThemeProvider>
        <Picker />
      </ThemeProvider>,
    );
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  });
});
