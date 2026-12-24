import * as React from "react";
import { type Table as TanStackTable } from "@tanstack/react-table";
import { Download, RefreshCw, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "#/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { Input } from "#/components/ui/input";
import { cn } from "#/lib/utils";

export interface DataTableToolbarProps<TData = unknown> {
  searchValue: string;
  onSearchChange: (v: string) => void;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  onSearchSubmit?: () => void;
  filters?: React.ReactNode;
  onReset?: () => void;
  hasActiveFilters?: boolean;
  onRefresh?: () => void;
  isFetching?: boolean;
  onExportCsv?: () => void;
  onExportJson?: () => void;
  table?: TanStackTable<TData>;
  actions?: React.ReactNode;
}

/** Search, faceted filter slot, refresh, export, and column visibility toolbar for DataTable. */
export function DataTableToolbar<TData = unknown>({
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  searchAriaLabel,
  onSearchSubmit,
  filters,
  onReset,
  hasActiveFilters = false,
  onRefresh,
  isFetching = false,
  onExportCsv,
  onExportJson,
  table,
  actions,
}: DataTableToolbarProps<TData>) {
  const hideableColumns = React.useMemo(() => {
    if (!table) return [];
    return table
      .getAllColumns()
      .filter(
        (column) =>
          column.getCanHide() &&
          (typeof column.accessorFn !== "undefined" || typeof column.columnDef.header === "string"),
      );
  }, [table]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSearchSubmit?.();
  };

  const canExport = Boolean(onExportCsv || onExportJson);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-1 flex-wrap items-center gap-2">
        <form onSubmit={handleSubmit} className="relative w-full max-w-xs min-w-[200px]">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchValue}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchAriaLabel ?? searchPlaceholder}
            className="h-9 pr-8 pl-9 text-xs"
          />
          {searchValue.length > 0 && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 inline-flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-ink-3 transition-colors duration-150 hover:bg-panel-2 hover:text-ink-1 focus-visible:ring-2 focus-visible:ring-coral-500/35 focus-visible:outline-none"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </form>

        {filters}

        {hasActiveFilters && onReset && (
          <Button type="button" variant="ghost" size="sm" onClick={onReset} className="h-9 px-3">
            <span>Reset</span>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {actions}

        {onRefresh && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isFetching}
            aria-label="Refresh"
            className="h-9"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", isFetching && "motion-safe:animate-spin")}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        )}

        {canExport && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="h-9">
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Download view</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {onExportCsv && (
                <DropdownMenuItem onSelect={onExportCsv}>Export CSV</DropdownMenuItem>
              )}
              {onExportJson && (
                <DropdownMenuItem onSelect={onExportJson}>Export JSON</DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {hideableColumns.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="h-9">
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Columns</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel>Toggle columns</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {hideableColumns.map((column) => {
                const label =
                  typeof column.columnDef.header === "string" ? column.columnDef.header : column.id;
                return (
                  <DropdownMenuCheckboxItem
                    key={column.id}
                    checked={column.getIsVisible()}
                    onCheckedChange={(checked) => column.toggleVisibility(Boolean(checked))}
                  >
                    <span className="truncate">{label}</span>
                  </DropdownMenuCheckboxItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}
