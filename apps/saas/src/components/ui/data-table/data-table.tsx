import { flexRender, type Table as TanStackTable } from "@tanstack/react-table";
import { AlertCircle } from "lucide-react";
import { Button } from "#/components/ui/button";
import { Skeleton } from "#/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table";

export interface DataTableProps<TData> {
  table: TanStackTable<TData>;
  ariaLabel: string;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  emptyMessage?: string;
}

const SKELETON_ROWS = 5;

/** TanStack Table renderer with Sextant rounded ceramic/obsidian surfaces and empty/loading/error states. */
export function DataTable<TData>({
  table,
  ariaLabel,
  isLoading = false,
  error = null,
  onRetry,
  retryLabel = "Try again",
  emptyMessage = "No records found.",
}: DataTableProps<TData>) {
  const visibleColumnCount = Math.max(table.getVisibleLeafColumns().length, 1);
  const rows = table.getRowModel().rows;

  return (
    <div className="overflow-hidden rounded-[22px] border border-border bg-panel/90 shadow-xs">
      {error ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center"
        >
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-down/25 bg-down/10 text-down">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="max-w-md text-sm text-ink-2">{error}</p>
          {onRetry && (
            <Button type="button" variant="outline" size="sm" onClick={onRetry}>
              {retryLabel}
            </Button>
          )}
        </div>
      ) : (
        <Table aria-label={ariaLabel}>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="hover:bg-transparent">
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id} colSpan={header.colSpan}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: SKELETON_ROWS }).map((_, rowIndex) => (
                <TableRow key={`skeleton-row-${rowIndex}`} className="hover:bg-transparent">
                  {Array.from({ length: visibleColumnCount }).map((__, colIndex) => (
                    <TableCell key={`skeleton-cell-${rowIndex}-${colIndex}`}>
                      <Skeleton className="h-4 w-full max-w-[160px]" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : rows.length > 0 ? (
              rows.map((row) => (
                <TableRow key={row.id} data-state={row.getIsSelected() ? "selected" : undefined}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={visibleColumnCount}
                  className="h-28 text-center text-sm text-ink-3"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
