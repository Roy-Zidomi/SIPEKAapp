import type { Metadata } from "next";
import { EmailNotificationControl } from "@/components/notifications/email-notification-control";
import { NotificationList } from "@/components/notifications/notification-list";
import { PushNotificationControl } from "@/components/notifications/push-notification-control";
import { Pagination } from "@/components/ui/pagination";
import { requirePageActor } from "@/lib/auth/actor";
import { withActorTransaction } from "@/lib/db/transaction";
import { pageFromParam, toPage } from "@/lib/http/pagination";
import { readEmailPreference } from "@/modules/notifications/email-preferences";
import { emailDeliveryAvailable } from "@/modules/notifications/email-settings";

export const metadata: Metadata = { title: "Notifikasi" };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const actor = await requirePageActor();
  const page = pageFromParam((await searchParams).page);
  const { rows, email } = await withActorTransaction(actor, async (tx) => ({
    rows: await tx<Array<{
      id: string;
      title: string;
      body: string;
      action_url: string;
      resource_type: string;
      is_read: boolean;
      created_at: Date;
      total_count: number;
    }>>`
      select notification.id, notification.title, notification.body, notification.action_url,
        notification.resource_type, notification.is_read, notification.created_at,
        count(*) over()::int as total_count
      from app.notifications notification
      order by notification.created_at desc, notification.id desc
      limit ${page.page_size} offset ${page.offset}
    `,
    email: await readEmailPreference(tx, actor),
  }));
  const result = toPage(rows, page);
  const items = result.items.map((row) => ({ ...row, created_at: row.created_at.toISOString() }));

  return <div>
    <p className="eyebrow">Pusat pemberitahuan</p>
    <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em]">Notifikasi Anda</h1>
    <p className="mb-7 mt-3 max-w-3xl leading-7 text-[var(--foreground-muted)]">Hanya pembaruan yang ditujukan kepada akun Anda yang ditampilkan.</p>
    <PushNotificationControl />
    <EmailNotificationControl initial={{ ...email, configured: emailDeliveryAvailable() }} />
    <NotificationList initialItems={items} />
    <Pagination basePath="/app/notifications" params={{}} page={page.page} pageSize={page.page_size} total={result.total} shown={items.length} />
  </div>;
}
