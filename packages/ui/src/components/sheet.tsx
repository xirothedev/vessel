"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { Dialog as DialogPrimitive } from "radix-ui";
import { ICON } from "../icons/registry";
import { cn } from "../lib/cn";
import { useFocusReturn } from "../lib/use-focus-return";
import { DialogHeader, overlayClass, type DialogProps } from "./dialog";
import { IconButton } from "./icon-button";

const sheetVariants = cva(
  "fixed z-50 flex flex-col gap-4 overflow-y-auto border-line bg-overlay p-6 shadow-dialog animate-overlay-in",
  {
    variants: {
      side: {
        left: "inset-y-0 left-0 w-3/4 max-w-sm border-r",
        right: "inset-y-0 right-0 w-3/4 max-w-sm border-l",
        bottom: "inset-x-0 bottom-0 max-h-dvh rounded-t-lg border-t",
      },
    },
    defaultVariants: { side: "right" },
  },
);

export type SheetProps = DialogProps & VariantProps<typeof sheetVariants>;

/** Drawer for mobile navigation and split-pane drilldowns. */
export function Sheet({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  closeLabel,
  footer,
  children,
  className,
  side,
}: SheetProps) {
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
          className={cn(sheetVariants({ side }), className)}
        >
          <DialogHeader title={title} description={description} />
          {children}
          {footer ? (
            <div className="mt-auto flex flex-wrap justify-end gap-2">
              {footer}
            </div>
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
