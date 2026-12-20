"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

export function Pagination({
  page,
  pageCount,
  total,
  filteredCount,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [5, 10, 20, 50],
  className,
  noun = "items",
}: {
  page: number;
  pageCount: number;
  total: number;
  filteredCount: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  className?: string;
  noun?: string;
}) {
  const from = filteredCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, filteredCount);

  return (
    <div
      className={cn(
        "flex flex-col gap-2 border-t border-[var(--line)] pt-3 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <p className="text-xs text-muted sm:text-sm">
        Showing <span className="font-semibold text-heading">{from}–{to}</span> of{" "}
        <span className="font-semibold text-heading">{filteredCount}</span> {noun}
        {filteredCount !== total ? (
          <span className="text-muted"> (filtered from {total})</span>
        ) : null}
      </p>
      <div className="flex items-center justify-between gap-2 sm:justify-end">
        {onPageSizeChange ? (
          <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted">
            Rows
            <select
              className="field !w-auto !px-2 !py-1 !text-xs"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
            >
              {pageSizeOptions.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </Button>
          <span className="min-w-[2.75rem] text-center text-xs font-semibold text-heading">
            {page}/{pageCount}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={page >= pageCount}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
