import { PAGE_SIZE_DEFAULT, PAGE_SIZE_MAX, type Paginated } from '@velvet/shared';
import { AppError } from './errors.js';

export interface PageParams {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
  sort?: { field: string; direction: 'asc' | 'desc' };
}

function toInt(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

export function parsePage(query: Record<string, unknown> | { page?: unknown; pageSize?: unknown; sort?: unknown } = {}): PageParams {
  const q = query as Record<string, unknown>;
  const page = Math.max(1, toInt(q.page, 1));
  const pageSize = Math.min(PAGE_SIZE_MAX, Math.max(1, toInt(q.pageSize, PAGE_SIZE_DEFAULT)));
  const rawSort = typeof q.sort === 'string' ? q.sort.trim() : '';
  const sort = rawSort
    ? { field: rawSort.replace(/^-/, ''), direction: rawSort.startsWith('-') ? ('desc' as const) : ('asc' as const) }
    : undefined;
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize, sort };
}

export function toPage<T>(items: T[], total: number, page: number, pageSize: number): Paginated<T> {
  return { data: items, meta: { page, pageSize, total } };
}

export function orderByFrom<F extends string>(
  sort: PageParams['sort'],
  allowed: readonly F[] | Record<string, F>,
  fallback: Record<string, 'asc' | 'desc'>,
): Record<string, 'asc' | 'desc'> {
  if (!sort) return fallback;
  const map: Record<string, string> = Array.isArray(allowed)
    ? Object.fromEntries((allowed as readonly string[]).map((f) => [f, f]))
    : (allowed as Record<string, string>);
  const column = map[sort.field];
  if (!column) throw new AppError('VALIDATION_FAILED', `Cannot sort by "${sort.field}"`, 400, { allowed: Object.keys(map) });
  return { [column]: sort.direction };
}
