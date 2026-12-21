import { settings } from "@/lib/server/guard";

export const runtime = "nodejs";

/** Public: which speech engine the work runs now ("local" = free, in the browser; "cloud" = hosted Whisper). */
export async function GET() {
  const { engine } = await settings();
  return new Response(JSON.stringify({ engine }), {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" },
  });
}
