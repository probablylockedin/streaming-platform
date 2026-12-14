const request = async (url: string, fetcher: typeof fetch): Promise<Record<string, unknown>> => {
  let response: Response;
  try {
    response = await fetcher(url, {
      signal: AbortSignal.timeout(12_000),
      headers: { "User-Agent": "LumenStreamingPrototype/1.0 (official video metadata)" },
    });
  } catch {
    throw new Error("YouTube metadata could not be reached.");
  }
  if (!response.ok) throw new Error("YouTube did not return public embed metadata.");
  return await response.json() as Record<string, unknown>;
};

const clean = (value: unknown): string =>
  typeof value === "string" ? value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() : "";

export async function getYouTubeEmbedInfo(
  videoId: string,
  fetcher: typeof fetch = fetch,
): Promise<{ title: string; channel: string; sourceUrl: string }> {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw new Error("Enter a valid 11-character YouTube video ID.");
  const url = new URL("https://www.youtube.com/oembed");
  url.searchParams.set("url", "https://www.youtube.com/watch?v=" + videoId);
  url.searchParams.set("format", "json");
  const response = await request(url.toString(), fetcher);
  const title = clean(response.title);
  const channel = clean(response.author_name);
  if (!title || !channel) throw new Error("YouTube did not return public embed metadata.");
  return { title, channel, sourceUrl: "https://www.youtube.com/watch?v=" + videoId };
}
