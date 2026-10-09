import { z } from "zod";

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(50).default(20),
});

export type PageRequest = { page: number; page_size: number; offset: number };

export function parsePagination(searchParams: URLSearchParams): PageRequest {
  const parsed = paginationSchema.parse({
    page: searchParams.get("page") ?? undefined,
    page_size: searchParams.get("page_size") ?? undefined,
  });

  return {
    ...parsed,
    offset: (parsed.page - 1) * parsed.page_size,
  };
}

export const listPageSize = 25;

/** The page requested by a list page's `?page=` param; anything invalid means the first page. */
export function pageFromParam(value: string | undefined, pageSize = listPageSize): PageRequest {
  const page = Math.min(Math.max(Number.parseInt(value ?? "", 10) || 1, 1), 10_000);
  return { page, page_size: pageSize, offset: (page - 1) * pageSize };
}

export type Page<T> = { items: T[]; page: number; page_size: number; total: number };

/** Builds a page from rows that carry `count(*) over() as total_count`. */
export function toPage<T extends { total_count: number }>(rows: T[], request: PageRequest): Page<Omit<T, "total_count">> {
  return {
    items: rows.map((row) => {
      const item: Partial<T> = { ...row };
      delete item.total_count;
      return item as Omit<T, "total_count">;
    }),
    page: request.page,
    page_size: request.page_size,
    total: Number(rows[0]?.total_count ?? 0),
  };
}
