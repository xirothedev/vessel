import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export type DataTableColumn<Row> = {
  id: string;
  header: string;
  cell: (row: Row) => ReactNode;
  align?: "start" | "end";
  /** Monospace for identifiers, versions, paths, and hashes. */
  mono?: boolean;
};

export type DataTableProps<Row> = {
  columns: readonly DataTableColumn<Row>[];
  rows: readonly Row[];
  getRowId: (row: Row) => string;
  /** Visually hidden table name; also names the scroll region. */
  caption: string;
  /** Rendered instead of the table body when `rows` is empty. */
  empty?: ReactNode;
  className?: string;
};

/**
 * Dense tables scroll inside a focusable `overflow-x-auto` region on narrow
 * viewports so every column stays reachable by keyboard.
 */
export function DataTable<Row>({
  columns,
  rows,
  getRowId,
  caption,
  empty,
  className,
}: DataTableProps<Row>) {
  if (rows.length === 0 && empty) return <>{empty}</>;
  return (
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className={cn("overflow-x-auto rounded-md border border-line", className)}
    >
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-raised text-xs text-fg-secondary">
          <tr>
            {columns.map((column) => (
              <th
                key={column.id}
                scope="col"
                className={cn(
                  "px-3 py-2 font-medium whitespace-nowrap",
                  column.align === "end" && "text-right",
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={getRowId(row)} className="hover:bg-raised">
              {columns.map((column) => (
                <td
                  key={column.id}
                  className={cn(
                    "px-3 py-2 align-top text-fg",
                    column.align === "end" && "text-right",
                    column.mono && "font-mono text-xs",
                  )}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
