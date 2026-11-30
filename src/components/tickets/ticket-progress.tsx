import { Steps } from "@phosphor-icons/react/dist/ssr";

import { formatDateTime, formatShortDateTime } from "@/lib/format/datetime";
import { labelOf, priorityLabels } from "@/lib/labels";
import {
  targetDistance, targetState, targetStateBadges, targetStateLabels, type TargetState,
} from "@/modules/tickets/targets";

type Milestones = {
  status: string;
  priority: string | null;
  submittedAt: Date | string;
  triagedAt?: Date | string | null;
  assignedAt?: Date | string | null;
  startedAt?: Date | string | null;
  resolvedAt?: Date | string | null;
  closedAt?: Date | string | null;
  terminatedAt?: Date | string | null;
  targetAt?: Date | string | null;
  /** How the target was set, such as "3 hari kerja" or "Direvisi Koordinator". */
  targetBasis?: string | null;
};

const steps = ["Dikirim", "Ditriage", "Ditugaskan", "Dikerjakan", "Verifikasi", "Selesai"] as const;

// The step the ticket is working on now; earlier steps are done.
const currentStep: Record<string, number> = {
  SUBMITTED: 1, NEED_INFORMATION: 1, TRIAGED: 2, ASSIGNED: 3, IN_PROGRESS: 3, WAITING: 3, RESOLVED: 4, CLOSED: steps.length,
};

const notes: Record<string, string> = {
  SUBMITTED: "Menunggu Koordinator memeriksa dan menentukan prioritas.",
  NEED_INFORMATION: "Koordinator meminta informasi tambahan dari pelapor.",
  TRIAGED: "Menunggu Koordinator menetapkan pelaksana.",
  ASSIGNED: "Pelaksana sudah ditetapkan dan akan mulai bekerja.",
  IN_PROGRESS: "Pekerjaan sedang berlangsung.",
  WAITING: "Pekerjaan tertunda, misalnya menunggu suku cadang atau akses ruangan.",
  RESOLVED: "Hasil pekerjaan sedang diperiksa Koordinator.",
};

/** A stepper of the ticket's lifecycle with the target resolution time underneath. */
export function TicketProgress(props: Milestones) {
  const terminal = props.status === "REJECTED" || props.status === "CANCELLED";
  const times = [props.submittedAt, props.triagedAt, props.assignedAt, props.startedAt, props.resolvedAt, props.closedAt];
  // A rejected or cancelled ticket stops after the last milestone it reached.
  const reached = terminal ? times.reduce<number>((last, value, index) => (value ? index + 1 : last), 1) : currentStep[props.status] ?? 1;
  const state: TargetState = targetState({ status: props.status, submittedAt: props.submittedAt, targetAt: props.targetAt, closedAt: props.closedAt });
  const open = !terminal && props.status !== "CLOSED";

  return <section aria-labelledby="progress-title" className="panel p-5 sm:p-6">
    <h2 className="card-title text-lg" id="progress-title"><Steps aria-hidden="true" className="card-title-icon" size={20} />Progres penanganan</h2>
    <ol className="ticket-steps mt-5">
      {steps.map((label, index) => {
        const done = index < reached;
        const current = !terminal && index === reached;
        return <li aria-current={current ? "step" : undefined} className={done ? "is-done" : current ? "is-current" : ""} key={label}>
          <span aria-hidden className="ticket-step-dot">{done ? "✓" : index + 1}</span>
          <span className="ticket-step-label">{label}</span>
          <span className="ticket-step-time">{done && times[index] ? formatShortDateTime(times[index]) : current ? "Sedang berjalan" : ""}</span>
        </li>;
      })}
      {terminal ? <li className="is-ended">
        <span aria-hidden className="ticket-step-dot">✕</span>
        <span className="ticket-step-label">{props.status === "REJECTED" ? "Ditolak" : "Dibatalkan"}</span>
        <span className="ticket-step-time">{formatShortDateTime(props.terminatedAt)}</span>
      </li> : null}
    </ol>
    {open && notes[props.status] ? <p className="mt-4 text-sm text-[var(--foreground-muted)]">{notes[props.status]}</p> : null}
    {state !== "NONE" ? <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[var(--border)] pt-4 text-sm">
      <span className={`badge ${targetStateBadges[state]}`}>{targetStateLabels[state]}</span>
      {props.targetAt ? <span>
        Target selesai <strong>{formatDateTime(props.targetAt)} WIB</strong>
        {props.priority ? ` · prioritas ${labelOf(priorityLabels, props.priority).toLowerCase()}` : ""}
        {props.targetBasis ? ` (${props.targetBasis.toLowerCase()})` : ""}
        {open ? ` · ${targetDistance(props.targetAt)}` : ""}
      </span> : <span className="text-[var(--foreground-muted)]">Target waktu muncul setelah Koordinator menentukan prioritas.</span>}
    </div> : null}
  </section>;
}
