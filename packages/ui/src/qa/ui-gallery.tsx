"use client";

import { Alert } from "../components/alert";
import { Badge } from "../components/badge";
import { Breadcrumb } from "../components/breadcrumb";
import { Button } from "../components/button";
import { FormField } from "../components/form-field";
import { IconButton } from "../components/icon-button";
import { Input } from "../components/input";
import { Select } from "../components/select";
import {
  STATUS,
  StatusIconLabel,
  type StatusKind,
} from "../components/status-icon-label";
import { Textarea } from "../components/textarea";
import { ToastProvider } from "../components/toast";
import { ICON } from "../icons/registry";
import { GalleryData } from "./gallery-data";
import { GalleryOverlays } from "./gallery-overlays";
import { GallerySection } from "./gallery-section";
import { useTheme, type ThemePreference } from "../theme/theme-provider";

/**
 * Rendered-page QA fixture. Apps mount it at a non-production route to check
 * tokens and primitives in a real browser. Copy here is fixture text only.
 */

const THEMES: readonly ThemePreference[] = ["light", "system", "dark"];
function ThemeSwitcher() {
  const { preference, setPreference } = useTheme();
  return (
    <div role="group" aria-label="Theme" className="flex gap-2">
      {THEMES.map((theme) => (
        <Button
          key={theme}
          size="sm"
          variant={preference === theme ? "primary" : "secondary"}
          aria-pressed={preference === theme}
          onClick={() => setPreference(theme)}
        >
          {theme}
        </Button>
      ))}
    </div>
  );
}

function Gallery() {
  return (
    <main
      id="main-content"
      className="mx-auto flex max-w-5xl flex-col gap-8 p-4 md:p-8"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">UI foundation</h1>
        <ThemeSwitcher />
      </header>
      <Breadcrumb
        label="Breadcrumb"
        items={[
          { label: "Home", href: "/" },
          { label: "QA", href: "/qa" },
          { label: "UI" },
        ]}
      />
      <GallerySection title="Buttons">
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Danger</Button>
        <Button variant="link">Link</Button>
        <Button loading>Loading</Button>
        <Button disabled>Disabled</Button>
        <IconButton icon={ICON.copy} label="Copy" variant="secondary" />
        <IconButton icon={ICON.settings} label="Settings" variant="secondary" />
      </GallerySection>
      <GallerySection title="Forms">
        <div className="flex w-full flex-col gap-4 md:max-w-md">
          <FormField label="Name" hint="Use a short name.">
            {(c) => <Input {...c} />}
          </FormField>
          <FormField
            label="Locator"
            error="Locator is not valid. Enter a full URL."
          >
            {(c) => <Input {...c} defaultValue="nope" />}
          </FormField>
          <FormField label="Kind">
            {({ id }) => (
              <Select
                id={id}
                options={[
                  { value: "git", label: "Git" },
                  { value: "docs", label: "Docs site" },
                ]}
              />
            )}
          </FormField>
          <FormField label="Notes">
            {({ id }) => <Textarea id={id} />}
          </FormField>
        </div>
      </GallerySection>
      <GallerySection title="Status and badges">
        {(Object.keys(STATUS) as StatusKind[]).map((status) => (
          <StatusIconLabel key={status} status={status} label={status} />
        ))}
        {(
          [
            "neutral",
            "accent",
            "success",
            "warning",
            "danger",
            "info",
            "citation",
            "provenance",
          ] as const
        ).map((tone) => (
          <Badge key={tone} tone={tone}>
            {tone}
          </Badge>
        ))}
      </GallerySection>
      <GallerySection title="Alerts">
        <div className="flex w-full flex-col gap-3">
          <Alert tone="info" title="Information">
            Plain text message.
          </Alert>
          <Alert tone="success" title="Success">
            Plain text message.
          </Alert>
          <Alert tone="warning" title="Warning">
            Plain text message.
          </Alert>
          <Alert tone="danger" title="Danger">
            Plain text message.
          </Alert>
        </div>
      </GallerySection>
      <GalleryData />
      <GalleryOverlays />
    </main>
  );
}

export function UiGallery() {
  return (
    <ToastProvider
      dismissLabel="Dismiss notification"
      regionLabel="Notifications"
    >
      <Gallery />
    </ToastProvider>
  );
}
