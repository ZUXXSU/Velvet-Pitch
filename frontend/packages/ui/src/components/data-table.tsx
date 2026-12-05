'use client';

import { columnVisibilityFeature, flexRender, tableFeatures, useTable, type ColumnDef, type RowData } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { cn } from '../lib/cn';
import { Checkbox } from './controls';
import { Skeleton } from './skeleton';

export interface DataTableColumn<T> {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  sortKey?: string;
  sortable?: boolean;
  align?: 'left' | 'right' | 'center';
  className?: string;
  headerClassName?: string;
  hideOnMobile?: boolean;
}

export interface DataTableProps<T extends RowData> {
  columns: DataTableColumn<T>[];
  data: T[];
  getRowId: (row: T) => string;
  loading?: boolean;
  emptyState?: ReactNode;
  sort?: string | null;
  onSortChange?: (sort: string | null) => void;
  page?: number;
  pageSize?: number;
  total?: number;
  onPageChange?: (page: number) => void;
  selectable?: boolean;
  selectedIds?: string[];
  onSelectedIdsChange?: (ids: string[]) => void;
  onRowClick?: (row: T) => void;
  bulkActions?: (selectedIds: string[]) => ReactNode;
  toolbar?: ReactNode;
  className?: string;
  caption?: string;
}

const _features = tableFeatures({ columnVisibilityFeature });

const alignClass = { left: 'text-left', right: 'text-right', center: 'text-center' } as const;

export function DataTable<T extends RowData>({
  columns,
  data,
  getRowId,
  loading = false,
  emptyState,
  sort,
  onSortChange,
  page = 1,
  pageSize = 20,
  total,
  onPageChange,
  selectable = false,
  selectedIds = [],
  onSelectedIdsChange,
  onRowClick,
  bulkActions,
  toolbar,
  className,
  caption,
}: DataTableProps<T>) {
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const pageIds = useMemo(() => data.map(getRowId), [data, getRowId]);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const someOnPage = pageIds.some((id) => selected.has(id));

  const togglePage = (checked: boolean) => {
    if (!onSelectedIdsChange) return;
    const next = new Set(selected);
    for (const id of pageIds) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    onSelectedIdsChange([...next]);
  };
  const toggleRow = (id: string, checked: boolean) => {
    if (!onSelectedIdsChange) return;
    const next = new Set(selected);
    if (checked) next.add(id);
    else next.delete(id);
    onSelectedIdsChange([...next]);
  };

  const tableColumns = useMemo<ColumnDef<typeof _features, T>[]>(() => {
    const cols: ColumnDef<typeof _features, T>[] = columns.map((c) => ({
      id: c.id,
      header: () => c.header,
      cell: (ctx) => c.cell(ctx.row.original),
    }));
    return cols;
  }, [columns]);

  const table = useTable<typeof _features, T>({
    features: _features,
    columns: tableColumns,
    data,
    getRowId: (row: T) => getRowId(row),
  });

  const colById = useMemo(() => new Map(columns.map((c) => [c.id, c])), [columns]);
  const totalPages = total !== undefined ? Math.max(1, Math.ceil(total / pageSize)) : undefined;

  const sortState = (c: DataTableColumn<T>): 'asc' | 'desc' | null => {
    const key = c.sortKey ?? c.id;
    if (!sort) return null;
    if (sort === key) return 'asc';
    if (sort === `-${key}`) return 'desc';
    return null;
  };
  const cycleSort = (c: DataTableColumn<T>) => {
    if (!onSortChange) return;
    const key = c.sortKey ?? c.id;
    const s = sortState(c);
    onSortChange(s === null ? key : s === 'asc' ? `-${key}` : null);
  };

  return (
    <div className={cn('card-solid min-w-0 max-w-full overflow-hidden rounded-card', className)}>
      {toolbar ? <div className="flex flex-wrap items-center gap-3 border-b border-outline px-5 py-4">{toolbar}</div> : null}
      {selectable && selectedIds.length > 0 && bulkActions ? (
        <div className="flex flex-wrap items-center gap-3 border-b border-outline bg-accent-soft/50 px-5 py-3">
          <span className="text-label font-semibold text-on-surface">{selectedIds.length} selected</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">{bulkActions(selectedIds)}</div>
        </div>
      ) : null}
      <div className="relative min-w-full max-w-full overflow-x-auto overscroll-x-contain">
        <table className="w-full min-w-[640px] border-collapse text-body">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-outline bg-[linear-gradient(180deg,color-mix(in_oklab,var(--accent-soft)_70%,transparent),transparent)] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] dark:shadow-none">
                {selectable ? (
                  <th scope="col" className="w-12 py-3 pl-5">
                    <Checkbox
                      checked={allOnPage}
                      indeterminate={!allOnPage && someOnPage}
                      onCheckedChange={togglePage}
                      label="Select all rows on this page"
                    />
                  </th>
                ) : null}
                {hg.headers.map((header) => {
                  const c = colById.get(header.column.id);
                  if (!c) return null;
                  const sortable = c.sortable && !!onSortChange;
                  const s = sortState(c);
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={s === 'asc' ? 'ascending' : s === 'desc' ? 'descending' : undefined}
                      className={cn(
                        'whitespace-nowrap px-4 py-3 text-caption font-semibold uppercase tracking-wide text-on-surface-variant first:pl-5 last:pr-5',
                        alignClass[c.align ?? 'left'],
                        c.hideOnMobile && 'hidden md:table-cell',
                        c.headerClassName,
                      )}
                    >
                      {sortable ? (
                        <button
                          type="button"
                          onClick={() => cycleSort(c)}
                          className="-mx-2 inline-flex items-center gap-1 rounded-pill px-2 py-1 transition-colors hover:bg-[var(--glass-fill-strong)] hover:text-on-surface"
                        >
                          {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                          {s === 'asc' ? <ArrowUp className="size-3.5" /> : s === 'desc' ? <ArrowDown className="size-3.5" /> : <ArrowUpDown className="size-3.5 opacity-50" />}
                        </button>
                      ) : header.isPlaceholder ? null : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className={loading ? undefined : 'stagger-in'}>
            {loading
              ? Array.from({ length: Math.min(pageSize, 8) }, (_, i) => (
                  <tr key={`sk-${i}`} className="border-b border-outline/60 last:border-0">
                    {selectable ? (
                      <td className="py-4 pl-5">
                        <Skeleton className="size-6 rounded-full" />
                      </td>
                    ) : null}
                    {columns.map((c) => (
                      <td key={c.id} className={cn('px-4 py-4 first:pl-5 last:pr-5', c.hideOnMobile && 'hidden md:table-cell')}>
                        <Skeleton className="h-4 w-3/4" />
                      </td>
                    ))}
                  </tr>
                ))
              : table.getRowModel().rows.map((row) => {
                  const id = row.id;
                  const isSel = selected.has(id);
                  return (
                    <tr
                      key={id}
                      onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                      className={cn(
                        'border-b border-outline/60 transition-colors last:border-0',
                        onRowClick && 'cursor-pointer hover:bg-accent-soft/35',
                        isSel && 'bg-accent-soft/40',
                      )}
                    >
                      {selectable ? (
                        <td className="py-3 pl-5" onClick={(e) => e.stopPropagation()}>
                          <Checkbox checked={isSel} onCheckedChange={(v) => toggleRow(id, v)} label="Select row" />
                        </td>
                      ) : null}
                      {row.getVisibleCells().map((cell) => {
                        const c = colById.get(cell.column.id);
                        return (
                          <td
                            key={cell.id}
                            className={cn(
                              'px-4 py-3 align-middle text-on-surface first:pl-5 last:pr-5',
                              alignClass[c?.align ?? 'left'],
                              c?.hideOnMobile && 'hidden md:table-cell',
                              c?.className,
                            )}
                          >
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>
      {!loading && data.length === 0 ? <div className="px-5">{emptyState}</div> : null}
      {onPageChange && totalPages !== undefined && total !== undefined && total > 0 ? (
        <Pagination page={page} totalPages={totalPages} total={total} pageSize={pageSize} onPageChange={onPageChange} className="border-t border-outline px-5 py-3" />
      ) : null}
    </div>
  );
}

export interface PaginationProps {
  page: number;
  totalPages: number;
  total?: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  className?: string;
}

export function Pagination({ page, totalPages, total, pageSize, onPageChange, className }: PaginationProps) {
  const from = total !== undefined && pageSize ? (page - 1) * pageSize + 1 : undefined;
  const to = total !== undefined && pageSize ? Math.min(total, page * pageSize) : undefined;
  return (
    <div className={cn('flex items-center justify-between gap-3', className)}>
      <p className="text-caption text-on-surface-variant tabular">
        {from !== undefined && to !== undefined && total !== undefined ? `${from}–${to} of ${total}` : `Page ${page} of ${totalPages}`}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="glass-strong press glint icon-3d relative inline-flex size-10 items-center justify-center rounded-full text-on-surface disabled:opacity-40"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="min-w-14 text-center text-label tabular text-on-surface">
          {page} / {totalPages}
        </span>
        <button
          type="button"
          aria-label="Next page"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="glass-strong press glint icon-3d relative inline-flex size-10 items-center justify-center rounded-full text-on-surface disabled:opacity-40"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
}
