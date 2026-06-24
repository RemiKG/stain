// /api/ofac — live OFAC SDN feed status (count, source, sync time).
// Used by Settings + the topbar "feed synced" indicator.

import { loadOfac } from "@/lib/engine/labels";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const feed = await loadOfac();
  return Response.json({
    count: feed.count,
    source: feed.source,
    syncedAt: feed.syncedAt,
    live: feed.live,
  });
}
