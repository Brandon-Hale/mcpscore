import { api } from "@/lib/api";
import { renderBadge } from "@/lib/badge";

export async function GET(_request: Request, { params }: { params: Promise<{ serverId: string }> }) {
  const { serverId } = await params;
  let result: Parameters<typeof renderBadge>[0] = null;
  try {
    const server = await api.getServer(serverId);
    if (server) result = { score: server.latestScore, grade: server.latestGrade };
  } catch {
    // Show the neutral badge rather than a broken image in someone's README.
  }
  return new Response(renderBadge(result), {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      // GitHub proxies README images; a short CDN cache keeps badges fresh without hammering the API.
      "cache-control": "public, max-age=0, s-maxage=300, stale-while-revalidate=3600",
    },
  });
}
