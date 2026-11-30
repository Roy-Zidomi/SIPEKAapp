"use client";

import { Star } from "@phosphor-icons/react";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { formatDateTime } from "@/lib/format/datetime";
import { mutateApi } from "@/lib/http/client";

export const ratingLabels: Record<number, string> = {
  1: "Sangat tidak puas",
  2: "Tidak puas",
  3: "Cukup",
  4: "Puas",
  5: "Sangat puas",
};

function Stars({ rating }: { rating: number }) {
  return <span aria-hidden className="tracking-[0.15em] text-[#d97706]">{"★".repeat(rating)}<span className="text-[var(--border)]">{"★".repeat(5 - rating)}</span></span>;
}

type Feedback = { rating: number; comment: string | null; created_at: string | Date };

/**
 * The reporter rates a closed ticket once; afterwards everyone allowed to see
 * the rating sees it. A reporter can also open a follow-up report from here.
 */
export function TicketFeedback({ ticketId, feedback, canRate, followUpHref }: {
  ticketId: string;
  feedback: Feedback | null;
  /** True for the reporter while the rating window is open and no rating exists. */
  canRate: boolean;
  /** Where the reporter starts a follow-up report; omitted for other roles. */
  followUpHref?: string;
}) {
  const router = useRouter();
  const [rating, setRating] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rating) { setError("Pilih jumlah bintang terlebih dahulu."); return; }
    const comment = String(new FormData(event.currentTarget).get("comment") ?? "");
    setPending(true); setError(undefined);
    try {
      await mutateApi(`/api/v1/tickets/${ticketId}/feedback`, { rating, comment: comment || null });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Penilaian gagal dikirim.");
    } finally {
      setPending(false);
    }
  }

  const followUp = followUpHref ? <p className="mt-4 text-sm text-[var(--foreground-muted)]">Masalah muncul lagi? <Link className="font-semibold text-[var(--accent-strong)]" href={followUpHref}>Buat laporan lanjutan</Link> yang terhubung dengan laporan ini.</p> : null;

  if (feedback) {
    return <section aria-labelledby="feedback-title" className="panel p-5 sm:p-6">
      <h2 className="card-title text-lg" id="feedback-title"><Star aria-hidden="true" className="card-title-icon" size={20} />Penilaian pelapor</h2>
      <p className="mt-3 flex flex-wrap items-center gap-2"><Stars rating={feedback.rating} /><strong>{feedback.rating} dari 5</strong><span className="text-sm text-[var(--foreground-muted)]">· {ratingLabels[feedback.rating]} · {formatDateTime(feedback.created_at)}</span></p>
      {feedback.comment ? <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{feedback.comment}</p> : null}
      {followUp}
    </section>;
  }
  if (!canRate) return followUp ? <section className="panel p-5 sm:p-6">{followUp}</section> : null;

  return <section aria-labelledby="feedback-title" className="panel p-5 sm:p-6">
    <h2 className="card-title text-lg" id="feedback-title"><Star aria-hidden="true" className="card-title-icon" size={20} />Bagaimana penanganan laporan ini?</h2>
    <p className="mt-1 text-sm text-[var(--foreground-muted)]">Penilaian Anda membantu unit layanan memperbaiki kualitas. Hanya Koordinator yang melihatnya.</p>
    <form className="mt-4 grid gap-4" onSubmit={submit}>
      <fieldset>
        <legend className="form-label">Tingkat kepuasan</legend>
        <div className="rating-input flex flex-wrap gap-2">
          {[1, 2, 3, 4, 5].map((value) => <label className={`rating-option ${rating >= value ? "is-active" : ""}`} key={value} title={ratingLabels[value]}>
            <input checked={rating === value} className="sr-only" name="rating" onChange={() => setRating(value)} type="radio" value={value} />
            <span aria-hidden>★</span><span className="sr-only">{value} – {ratingLabels[value]}</span>
          </label>)}
          {rating ? <span className="self-center text-sm font-semibold">{ratingLabels[rating]}</span> : null}
        </div>
      </fieldset>
      <div><label className="form-label" htmlFor="feedback-comment">Komentar <span className="font-normal text-[var(--foreground-muted)]">(opsional)</span></label><textarea className="form-control min-h-20" id="feedback-comment" maxLength={1000} name="comment" placeholder="Apa yang sudah baik atau perlu diperbaiki?" /></div>
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      <button className="button button-primary justify-self-start" disabled={pending} type="submit">{pending ? "Mengirim…" : "Kirim penilaian"}</button>
    </form>
    {followUp}
  </section>;
}
