import { NotificationList } from "@/components/notifications/notification-list";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";

export default async function NotificationsPage() {
  const actor = await requirePageActor(["TECHNICIAN"]);
  const rows = await withActorTransaction(actor, (tx) => tx<Array<{
    id: string;
    ticket_id: string;
    ticket_number: string;
    title: string;
    body: string;
    is_read: boolean;
    created_at: Date;
  }>>`
    select notification.id, notification.ticket_id, ticket.ticket_number,
      notification.title, notification.body, notification.is_read, notification.created_at
    from app.notifications notification
    join app.tickets ticket on ticket.id = notification.ticket_id
    order by notification.created_at desc
    limit 100
  `);
  const items = rows.map((row) => ({ ...row, created_at: row.created_at.toISOString() }));

  return <div>
    <p className="eyebrow">Penugasan teknisi</p>
    <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Notifikasi Anda</h1>
    <p className="mb-7 mt-3 max-w-3xl leading-7 text-[var(--foreground-muted)]">Hanya penugasan yang secara khusus ditujukan kepada akun Anda yang muncul di halaman ini.</p>
    <NotificationList initialItems={items} />
  </div>;
}
