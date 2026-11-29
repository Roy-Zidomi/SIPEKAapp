import { currentActor } from "@/lib/auth/actor";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// A relative Location keeps the host the person scanned. An absolute URL built
// from request.url may name another host (Next.js reports 127.0.0.1 as
// localhost in development), whose cookies the browser would not send.
function redirectTo(path: string) {
  return new Response(null, {
    status: 303,
    // Where it leads depends on the session, so no cache may keep it.
    headers: { location: path, "cache-control": "private, no-store" },
  });
}

/**
 * The address printed in a room's QR code (PRD CLS-F04). It carries only the
 * room's id and grants nothing: someone signed in opens the room page, anyone
 * else signs in or registers first and then lands on that page.
 */
export async function GET(_request: Request, context: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await context.params;
  if (!uuidPattern.test(roomId)) return redirectTo("/app/readiness");
  const target = `/app/readiness/${roomId.toLowerCase()}`;
  const actor = await currentActor().catch(() => null);
  return redirectTo(actor ? target : `/login?next=${encodeURIComponent(target)}`);
}
