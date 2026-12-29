"use client";

import { useId, useState, type ReactNode } from "react";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { Textarea } from "./textarea";

export type ConfirmDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Affected counts and states, rendered before the confirm action. */
  summary?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  closeLabel: string;
  /** When set, a reason is mandatory and the confirm button stays disabled until filled. */
  reasonLabel?: string;
  tone?: "primary" | "danger";
  loading?: boolean;
  onConfirm: (reason: string) => void;
};

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  summary,
  confirmLabel,
  cancelLabel,
  closeLabel,
  reasonLabel,
  tone = "danger",
  loading = false,
  onConfirm,
}: ConfirmDialogProps) {
  const [reason, setReason] = useState("");
  const reasonId = useId();
  const blocked = reasonLabel !== undefined && reason.trim() === "";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setReason("");
        onOpenChange(next);
      }}
      title={title}
      description={description}
      closeLabel={closeLabel}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone}
            disabled={blocked}
            loading={loading}
            onClick={() => onConfirm(reason.trim())}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {summary}
      {reasonLabel === undefined ? null : (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={reasonId} className="text-sm font-medium text-fg">
            {reasonLabel}
          </label>
          <Textarea
            id={reasonId}
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
          />
        </div>
      )}
    </Dialog>
  );
}
