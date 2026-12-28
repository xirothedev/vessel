import { Button } from "../components/button";
import { CitationChip } from "../components/citation-chip";
import { CodeBlock } from "../components/code-block";
import { DataTable } from "../components/data-table";
import { DiffViewer } from "../components/diff-viewer";
import { EmptyState } from "../components/empty-state";
import { ErrorState } from "../components/error-state";
import { Pagination } from "../components/pagination";
import { ProvenanceBadge } from "../components/provenance-badge";
import { Skeleton } from "../components/skeleton";
import {
  StatusIconLabel,
  type StatusKind,
} from "../components/status-icon-label";
import { Tabs } from "../components/tabs";
import { GallerySection as Section } from "./gallery-section";

const ROWS = [
  {
    id: "1",
    name: "react",
    version: "19.3.1",
    status: "success" as StatusKind,
  },
  { id: "2", name: "next", version: "16.5.3", status: "running" as StatusKind },
  {
    id: "3",
    name: "tailwindcss",
    version: "4.3.3",
    status: "warning" as StatusKind,
  },
];
const DIFF = "@@ -1,2 +1,2 @@\n-const a = 1;\n+const a = 2;\n context line";

export function GalleryData() {
  return (
    <>
      <Section title="Evidence">
        <CitationChip
          citationId="cit_8f2a"
          label="Migration guide"
          href="#cit_8f2a"
          copyLabel="Copy citation ID"
          copiedLabel="Citation ID copied."
        />
        <ProvenanceBadge kind="snapshot" label="Snapshot" value="snap_2f9c" />
        <ProvenanceBadge kind="commit" label="Commit" value="b62bc20" />
      </Section>
      <Section title="Tabs">
        <Tabs
          label="Views"
          className="w-full"
          items={[
            {
              value: "docs",
              label: "Docs",
              content: <p className="text-sm">Docs panel.</p>,
            },
            {
              value: "upgrades",
              label: "Upgrades",
              content: <p className="text-sm">Upgrades panel.</p>,
            },
          ]}
        />
      </Section>
      <Section title="Table and pagination">
        <DataTable
          className="w-full"
          caption="Libraries"
          rows={ROWS}
          getRowId={(row) => row.id}
          columns={[
            { id: "name", header: "Library", cell: (row) => row.name },
            {
              id: "version",
              header: "Version",
              mono: true,
              cell: (row) => row.version,
            },
            {
              id: "status",
              header: "State",
              cell: (row) => (
                <StatusIconLabel status={row.status} label={row.status} />
              ),
            },
          ]}
        />
        <Pagination
          page={2}
          pageCount={9}
          label="Pages"
          previousLabel="Previous page"
          nextLabel="Next page"
          pageLabel={(p) => `Page ${p}`}
          onPageChange={() => {}}
        />
      </Section>
      <Section title="Code and diff">
        <CodeBlock
          className="w-full"
          title="shell"
          code="bun add @vessel/ui"
          copyLabel="Copy code"
          copiedLabel="Code copied."
        />
        <DiffViewer
          className="w-full"
          label="Diff"
          diff={DIFF}
          kindLabels={{ add: "Added", remove: "Removed" }}
        />
      </Section>
      <Section title="States">
        <Skeleton className="h-6 w-full" />
        <EmptyState
          className="w-full"
          title="No sources"
          description="Add a source to start."
          action={<Button>Add source</Button>}
        />
        <ErrorState
          className="w-full"
          title="Request failed"
          description="Try again in a moment."
          code="request_failed"
          requestId="req_01"
          codeLabel="Code"
          requestIdLabel="Request ID"
        />
      </Section>
    </>
  );
}
