"use client";

import { useEffect, type ReactNode } from "react";
import { Command } from "cmdk";
import { Dialog as DialogPrimitive } from "radix-ui";
import type { LucideIcon } from "lucide-react";
import { Icon } from "../icons/icon";
import { ICON } from "../icons/registry";
import { useFocusReturn } from "../lib/use-focus-return";
import { overlayClass } from "./dialog";

export type CommandItem = {
  id: string;
  label: string;
  hint?: string;
  icon?: LucideIcon;
  /** Extra search terms. */
  keywords?: readonly string[];
  onSelect: () => void;
};

export type CommandGroup = { heading: string; items: readonly CommandItem[] };

export type CommandPaletteProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: readonly CommandGroup[];
  /** Accessible name for the palette dialog. */
  label: string;
  placeholder: string;
  emptyLabel: string;
  footer?: ReactNode;
};

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

/** Opens on Cmd/Ctrl+K anywhere and on `/` when focus is not in a field. */
export function useCommandPaletteHotkey(onOpen: () => void): void {
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      const isChord =
        (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      const isSlash =
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !isTypingTarget(event.target);
      if (!isChord && !isSlash) return;
      event.preventDefault();
      onOpen();
    };
    document.addEventListener("keydown", listener);
    return () => document.removeEventListener("keydown", listener);
  }, [onOpen]);
}

export function CommandPalette({
  open,
  onOpenChange,
  groups,
  label,
  placeholder,
  emptyLabel,
  footer,
}: CommandPaletteProps) {
  const focusReturn = useFocusReturn();
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayClass} />
        <DialogPrimitive.Content
          {...focusReturn}
          aria-describedby={undefined}
          className="fixed inset-x-4 top-16 z-50 mx-auto max-w-xl md:top-24 overflow-hidden rounded-lg border border-line bg-overlay shadow-dialog"
        >
          <DialogPrimitive.Title className="sr-only">
            {label}
          </DialogPrimitive.Title>
          <Command label={label} className="flex flex-col">
            <div className="flex items-center gap-2 border-b border-line px-3">
              <Icon icon={ICON.search} className="text-fg-muted" />
              <Command.Input
                placeholder={placeholder}
                aria-label={placeholder}
                className="h-11 flex-1 bg-transparent text-sm text-fg placeholder:text-fg-muted focus:outline-none"
              />
            </div>
            <Command.List className="max-h-80 overflow-y-auto p-2">
              <Command.Empty className="px-3 py-6 text-center text-sm text-fg-muted">
                {emptyLabel}
              </Command.Empty>
              {groups.map((group) => (
                <Command.Group
                  key={group.heading}
                  heading={group.heading}
                  className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-fg-muted"
                >
                  {group.items.map((item) => (
                    <Command.Item
                      key={item.id}
                      value={item.id}
                      keywords={
                        item.keywords
                          ? [item.label, ...item.keywords]
                          : [item.label]
                      }
                      onSelect={() => {
                        item.onSelect();
                        onOpenChange(false);
                      }}
                      className="flex cursor-default items-center gap-2 rounded-md px-2 py-2 text-sm text-fg data-[selected=true]:bg-accent-subtle data-[selected=true]:text-accent pointer-coarse:min-h-touch"
                    >
                      {item.icon ? <Icon icon={item.icon} /> : null}
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.hint ? (
                        <span className="font-mono text-xs text-fg-muted">
                          {item.hint}
                        </span>
                      ) : null}
                    </Command.Item>
                  ))}
                </Command.Group>
              ))}
            </Command.List>
            {footer ? (
              <div className="border-t border-line px-3 py-2 text-xs text-fg-muted">
                {footer}
              </div>
            ) : null}
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
