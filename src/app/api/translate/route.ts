import { settings, clientIp, countTranslation, json, rateLimited, sameOrigin } from "@/lib/server/guard";
import { GatewayError, translate } from "@/lib/server/gateway";

export const runtime = "nodejs";

/** POST {text, to: "en" | "ja"} → {text}. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "forbidden" }, 403);
  // the paid engine is off unless switched on in /admin
  if ((await settings()).engine !== "cloud") return json({ error: "off" }, 403);
  if (rateLimited(`mt:${clientIp(req)}`, 40, 60_000)) return json({ error: "slow_down" }, 429);
  let text = "", to: "en" | "ja" = "en";
  try {
    const b = (await req.json()) as { text?: unknown; to?: unknown };
    text = typeof b.text === "string" ? b.text.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 300) : "";
    to = b.to === "ja" ? "ja" : "en";
  } catch {}
  if (!text) return json({ error: "bad_request" }, 400);
  try {
    const out = await translate(text, to, req.headers.get("x-vercel-oidc-token"));
    await countTranslation();
    return json({ text: out });
  } catch (e) {
    return json({ error: e instanceof GatewayError ? e.message : "upstream" }, 502);
  }
}
