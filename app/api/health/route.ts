import { logApiRoute } from "../route-log";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = logApiRoute("/api/health", () =>
  Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } }),
);
