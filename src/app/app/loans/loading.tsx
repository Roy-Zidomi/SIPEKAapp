export default function LoadingLoans() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Memuat daftar peminjaman">
      <div className="skeleton h-28" />
      <div className="skeleton h-36" />
      <div className="skeleton h-24" />
      <div className="skeleton h-72" />
    </div>
  );
}
