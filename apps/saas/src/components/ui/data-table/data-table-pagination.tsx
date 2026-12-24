import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "#/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select";

export interface DataTablePaginationProps {
  page: number;
  hasPrevious: boolean;
  hasNext: boolean;
  onPrevious: () => void;
  onNext: () => void;
  pageSize?: number;
  onPageSizeChange?: (size: number) => void;
  summary?: string;
}

const DEFAULT_PAGE_SIZES = [10, 20, 50, 100];

/** Cursor/offset-agnostic pagination bar with optional rows-per-page control. */
export function DataTablePagination({
  page,
  hasPrevious,
  hasNext,
  onPrevious,
  onNext,
  pageSize,
  onPageSizeChange,
  summary,
}: DataTablePaginationProps) {
  const pageSizeOptions =
    pageSize !== undefined && !DEFAULT_PAGE_SIZES.includes(pageSize)
      ? [...DEFAULT_PAGE_SIZES, pageSize].sort((a, b) => a - b)
      : DEFAULT_PAGE_SIZES;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-1 py-2">
      <div className="font-mono text-xs text-ink-3 tabular-nums">{summary ?? ""}</div>

      <div className="flex flex-wrap items-center gap-3">
        {pageSize !== undefined && onPageSizeChange && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-ink-3">Rows per page</span>
            <Select
              value={String(pageSize)}
              onValueChange={(value) => {
                const parsed = Number.parseInt(value, 10);
                if (Number.isFinite(parsed) && parsed > 0) {
                  onPageSizeChange(parsed);
                }
              }}
            >
              <SelectTrigger className="h-8 w-[76px] rounded-full px-3 text-xs font-mono tabular-nums">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pageSizeOptions.map((size) => (
                  <SelectItem key={size} value={String(size)} className="font-mono tabular-nums">
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <span className="font-mono text-xs font-medium text-ink-2 tabular-nums">
          {`Page ${page}`}
        </span>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onPrevious}
            disabled={!hasPrevious}
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Previous</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onNext} disabled={!hasNext}>
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
