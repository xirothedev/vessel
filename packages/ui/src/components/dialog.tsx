"use client";

import type { ReactNode } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { ICON } from "../icons/registry";
import { cn } from "../lib/cn";
import { useFocusReturn } from "../lib/use-focus-return";
import { IconButton } from "./icon-button";

export type DialogProps = {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: ReactNode;
  /** Required: every dialog has an accessible name. */
  title: string;
  description?: string;
  /** Accessible name for the close button. Apps own the copy. */
  closeLabel: string;
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
};

export const overlayClass = "fixed inset-0 z-50 bg-scrim animate-overlay-in";

export function DialogHeader({
  title,
  description,
}: Pick<DialogProps, "title" | "description">) {
  return (
    <div className="flex flex-col gap-1 pr-10">
      <DialogPrimitive.Title className="text-lg font-semibold tracking-tight text-fg">
        {title}
      </DialogPrimitive.Title>
      {description ? (
        <DialogPrimitive.Description className="text-sm text-fg-secondary">
          {description}
        </DialogPrimitive.Description>
      ) : null}
    </div>
  );
}

export function Dialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  closeLabel,
  footer,
  children,
  className,
}: DialogProps) {
  const focusReturn = useFocusReturn(!trigger);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {trigger ? (
        <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
      ) : null}
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={overlayClass} />
        <DialogPrimitive.Content
          {...focusReturn}
          {...(description ? {} : { "aria-describedby": undefined })}
          className={cn(
            "fixed inset-x-4 top-1/2 z-50 mx-auto flex max-h-dvh max-w-lg -translate-y-1/2 flex-col gap-4 overflow-y-auto",
            "rounded-lg border border-line bg-overlay p-6 shadow-dialog animate-overlay-in",
            className,
          )}
        >
          <DialogHeader title={title} description={description} />
          {children}
          {footer ? (
            <div className="flex flex-wrap justify-end gap-2">{footer}</div>
          ) : null}
          <DialogPrimitive.Close asChild>
            <IconButton
              icon={ICON.close}
              label={closeLabel}
              size="sm"
              className="absolute top-3 right-3"
            />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
