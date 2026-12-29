"use client";

import { useCallback, useState } from "react";
import { Button } from "../components/button";
import {
  CommandPalette,
  useCommandPaletteHotkey,
} from "../components/command-palette";
import { ConfirmDialog } from "../components/confirm-dialog";
import { Dialog } from "../components/dialog";
import { Popover } from "../components/popover";
import { Sheet } from "../components/sheet";
import { useToast } from "../components/toast";
import { Tooltip } from "../components/tooltip";
import { ICON } from "../icons/registry";
import { GallerySection as Section } from "./gallery-section";

export function GalleryOverlays() {
  const { toast } = useToast();
  const [confirm, setConfirm] = useState(false);
  const [palette, setPalette] = useState(false);
  const openPalette = useCallback(() => setPalette(true), []);
  useCommandPaletteHotkey(openPalette);
  return (
    <Section title="Overlays">
      <Dialog
        title="Dialog"
        description="Dialog description."
        closeLabel="Close"
        trigger={<Button variant="secondary">Dialog</Button>}
      >
        <p className="text-sm">Dialog body.</p>
      </Dialog>
      <Sheet
        title="Sheet"
        closeLabel="Close"
        side="left"
        trigger={<Button variant="secondary">Sheet</Button>}
      >
        <p className="text-sm">Sheet body.</p>
      </Sheet>
      <Button variant="danger" onClick={() => setConfirm(true)}>
        Confirm dialog
      </Button>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="Remove item"
        description="Two jobs are queued."
        confirmLabel="Remove"
        cancelLabel="Cancel"
        closeLabel="Close"
        reasonLabel="Reason"
        onConfirm={() => setConfirm(false)}
      />
      <Popover trigger={<Button variant="secondary">Popover</Button>}>
        Popover body.
      </Popover>
      <Tooltip content="Tooltip text">
        <Button variant="secondary">Tooltip</Button>
      </Tooltip>
      <Button
        variant="secondary"
        onClick={() =>
          toast({
            title: "Saved",
            description: "Source saved.",
            code: "source_saved",
            requestId: "req_01",
          })
        }
      >
        Toast
      </Button>
      <Button variant="secondary" onClick={openPalette}>
        Command palette
      </Button>
      <CommandPalette
        open={palette}
        onOpenChange={setPalette}
        label="Command palette"
        placeholder="Type a command"
        emptyLabel="No results."
        groups={[
          {
            heading: "Go to",
            items: [
              {
                id: "libraries",
                label: "Libraries",
                icon: ICON.libraries,
                onSelect: () => {},
              },
              {
                id: "sources",
                label: "Sources",
                icon: ICON.sources,
                onSelect: () => {},
              },
            ],
          },
        ]}
      />
    </Section>
  );
}
