import { z } from "zod";

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(50).default(20),
});

export function parsePagination(searchParams: URLSearchParams) {
  const parsed = paginationSchema.parse({
    page: searchParams.get("page") ?? undefined,
    page_size: searchParams.get("page_size") ?? undefined,
  });

  return {
    ...parsed,
    offset: (parsed.page - 1) * parsed.page_size,
  };
}
