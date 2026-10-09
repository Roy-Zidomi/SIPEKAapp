import Link from "next/link";

type PaginationProps = {
  basePath: string;
  /** Current filters, kept on every page link. */
  params: Record<string, string | undefined>;
  page: number;
  pageSize: number;
  total: number;
  shown: number;
};

export function Pagination({ basePath, params, page, pageSize, total, shown }: PaginationProps) {
  if (page === 1 && total <= pageSize) return null;
  const href = (target: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) if (value && key !== "page") search.set(key, value);
    if (target > 1) search.set("page", String(target));
    const query = search.toString();
    return query ? `${basePath}?${query}` : basePath;
  };
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const from = (page - 1) * pageSize + 1;

  // Past the last page the window count is unknown, so offer the way back instead of a range.
  if (!shown) {
    return (
      <nav aria-label="Navigasi halaman" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-[var(--foreground-muted)]">Tidak ada data pada halaman ini.</p>
        <Link className="button button-secondary" href={href(1)}>Ke halaman pertama</Link>
      </nav>
    );
  }

  return (
    <nav aria-label="Navigasi halaman" className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-[var(--foreground-muted)]">Menampilkan {from}–{from + shown - 1} dari {total}</p>
      <div className="flex gap-2">
        {page > 1 ? <Link className="button button-secondary" href={href(page - 1)} rel="prev">Sebelumnya</Link> : null}
        {page < lastPage ? <Link className="button button-secondary" href={href(page + 1)} rel="next">Berikutnya</Link> : null}
      </div>
    </nav>
  );
}
