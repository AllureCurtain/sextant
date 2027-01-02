import {
  flexRender,
  type ColumnMeta,
  type RowData,
  type Table as TanStackTable,
} from "@tanstack/react-table";
import { AlertCircle } from "lucide-react";
import { Button } from "#/components/ui/button";
import { Delayed } from "#/components/ui/delayed";
import { Skeleton } from "#/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table";
import { cn } from "#/lib/utils";

export interface DataTableProps<TData> {
  table: TanStackTable<TData>;
  ariaLabel: string;
  isLoading?: boolean;
  isFetching?: boolean;
  error?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  emptyMessage?: string;
}

const SKELETON_ROWS = 5;

function isColumnRightAligned<TData extends RowData>(
  meta: ColumnMeta<TData, unknown> | undefined,
): boolean {
  return (
    typeof meta === "object" &&
    meta !== null &&
    "align" in meta &&
    Reflect.get(meta, "align") === "right"
  );
}

/** TanStack Table renderer with Sextant rounded ceramic/obsidian surfaces and zero-flicker loading/fetching states. */
export function DataTable<TData>({
  table,
  ariaLabel,
  isLoading = false,
  isFetching = false,
  error = null,
  onRetry,
  retryLabel = "Try again",
  emptyMessage = "No records found.",
}: DataTableProps<TData>) {
  const visibleColumns = table.getVisibleLeafColumns();
  const visibleColumnCount = Math.max(visibleColumns.length, 1);
  const rows = table.getRowModel().rows;
  const isBackgroundFetching = isFetching && !isLoading;

  return (
    <div className="relative overflow-hidden rounded-xl border border-border bg-panel">
      {isBackgroundFetching && !error && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5 bg-coral-500 motion-safe:animate-pulse"
        />
      )}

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
                  <TableHead
                    key={header.id}
                    colSpan={header.colSpan}
                    className={cn(
                      isColumnRightAligned(header.column.columnDef.meta) &&
                        "text-right tabular-nums",
                    )}
                  >
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody
            className={cn("transition-opacity duration-150", isBackgroundFetching && "opacity-70")}
          >
            {isLoading ? (
              <Delayed delayMs={150}>
                {Array.from({ length: SKELETON_ROWS }).map((_, rowIndex) => (
                  <TableRow key={`skeleton-row-${rowIndex}`} className="hover:bg-transparent">
                    {Array.from({ length: visibleColumnCount }).map((__, colIndex) => {
                      const rightAligned = isColumnRightAligned(
                        visibleColumns[colIndex]?.columnDef.meta,
                      );
                      return (
                        <TableCell
                          key={`skeleton-cell-${rowIndex}-${colIndex}`}
                          className={cn(rightAligned && "text-right tabular-nums")}
                        >
                          <Skeleton
                            className={cn("h-4 w-full max-w-[160px]", rightAligned && "ml-auto")}
                          />
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </Delayed>
            ) : rows.length > 0 ? (
              rows.map((row) => (
                <TableRow key={row.id} data-state={row.getIsSelected() ? "selected" : undefined}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={cn(
                        isColumnRightAligned(cell.column.columnDef.meta) &&
                          "text-right tabular-nums",
                      )}
                    >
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
