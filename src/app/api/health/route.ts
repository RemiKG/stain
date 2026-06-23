// /api/health — capability flags for the client (no secrets exposed).

import { hasAsi, ASI_MODEL } from "@/lib/asi/client";
import { dataSourceName } from "@/lib/engine/chain";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return Response.json({
    ok: true,
    asi: hasAsi(), // is the agentic brain live? (boolean only — never the key)
    asiModel: ASI_MODEL,
    dataSource: dataSourceName, // "Blockscout (keyless)" or "Etherscan V2"
    chain: "Ethereum",
  });
}
