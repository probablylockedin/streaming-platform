export type MediaProvider = "archive" | "commons";
export type MediaCandidate = {
  provider: MediaProvider;
  sourceId: string;
  title: string;
  description: string;
  year: number | null;
  genre: string;
  posterUrl: string;
  sourceUrl: string;
  playbackUrl: string;
  playbackType: "file" | "hls";
  licenseName: string;
  licenseUrl: string;
  attribution: string;
  eligible: boolean;
};

const request = async (url: string, fetcher: typeof fetch): Promise<unknown> => {
  const response = await fetcher(url, { signal: AbortSignal.timeout(12_000), headers: { "User-Agent": "LumenStreamingPrototype/1.0 (metadata lookup)" } });
  if (!response.ok) throw new Error(`Media provider returned HTTP ${response.status}.`);
  return response.json();
};

const text = (value: unknown): string => {
  if (typeof value === "string") return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join(", ");
  return "";
};

const yearFrom = (value: unknown): number | null => {
  const match = text(value).match(/\b(18|19|20)\d{2}\b/);
  return match ? Number(match[0]) : null;
};

export function isApprovedLicense(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    if (parsed.hostname !== "creativecommons.org") return false;
    const license = parsed.pathname.toLowerCase().replace(/\/+$/, "");
    return /^\/licenses\/by(-sa)?\/\d+\.\d+$/.test(license)
      || /^\/publicdomain\/(zero|mark)\/1\.0$/.test(license);
  } catch {
    return false;
  }
}

function playableArchiveFile(files: unknown): { name: string; format: string; playbackType:"file"|"hls" } | undefined {
  if (!Array.isArray(files)) return undefined;
  const candidates = files.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const file = entry as Record<string, unknown>;
    const name = text(file.name);
    const format = text(file.format);
    if (file.private === "true"||file.private===true || !name || !/\.(mp4|m4v|webm|ogv|m3u8)$/i.test(name)) return [];
    if (!/mpeg4|h\.264|webm|ogg video|hls/i.test(format)) return [];
    const playbackType:"file"|"hls"=/\.m3u8$/i.test(name)?"hls":"file";
    return [{ name, format,playbackType }];
  });
  return candidates.find((file) => /\.(mp4|m4v)$/i.test(file.name))
    ?? candidates.find((file) => /\.webm$/i.test(file.name))
    ?? candidates[0];
}

async function archiveCandidate(item: Record<string, unknown>, fetcher: typeof fetch): Promise<MediaCandidate | null> {
  const sourceId = text(item.identifier);
  if (!/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(sourceId)) return null;
  const metadata = await request(`https://archive.org/metadata/${encodeURIComponent(sourceId)}`, fetcher) as Record<string, unknown>;
  const metadataItem = metadata.metadata && typeof metadata.metadata === "object" ? metadata.metadata as Record<string, unknown> : {};
  const file = playableArchiveFile(metadata.files);
  if (!file) return null;
  const licenseUrl = text(metadataItem.licenseurl || item.licenseurl);
  const licenseName = text(metadataItem.license || metadataItem.rights || item.license);
  const subjects = text(metadataItem.subject || item.subject);
  return {
    provider: "archive",
    sourceId,
    title: text(metadataItem.title || item.title) || sourceId,
    description: text(metadataItem.description || item.description),
    year: yearFrom(metadataItem.year || item.year || metadataItem.date),
    genre: subjects.split(",")[0]?.trim() || "Film",
    posterUrl: `https://archive.org/services/img/${encodeURIComponent(sourceId)}`,
    sourceUrl: `https://archive.org/details/${encodeURIComponent(sourceId)}`,
    playbackUrl: `https://archive.org/download/${encodeURIComponent(sourceId)}/${encodeURIComponent(file.name)}`,
    playbackType: file.playbackType,
    licenseName,
    licenseUrl,
    attribution: text(metadataItem.creator || item.creator),
    eligible: isApprovedLicense(licenseUrl),
  };
}

async function searchArchive(query: string, limit: number, fetcher: typeof fetch): Promise<MediaCandidate[]> {
  const phrase = `"${query.replace(/["\\]/g, " ").trim()}"`;
  const search = new URL("https://archive.org/advancedsearch.php");
  search.searchParams.set("q", `mediatype:movies AND title:${phrase}`);
  for (const field of ["identifier", "title", "description", "year", "subject", "creator", "licenseurl", "license"]) {
    search.searchParams.append("fl[]", field);
  }
  search.searchParams.set("rows", String(Math.min(limit * 3, 24)));
  search.searchParams.set("output", "json");
  const response = await request(search.toString(), fetcher) as { response?: { docs?: Record<string, unknown>[] } };
  const docs = response.response?.docs ?? [];
  const results: MediaCandidate[] = [];
  for (const doc of docs) {
    try {
      const candidate = await archiveCandidate(doc, fetcher);
      if (candidate) results.push(candidate);
      if (results.length >= limit) break;
    } catch (error) {
      if (error instanceof Error && error.name === "TimeoutError") continue;
    }
  }
  return results;
}

function extMetadata(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value).map(([key, raw]) => [
    key,
    text(raw && typeof raw === "object" && "value" in raw ? (raw as { value: unknown }).value : raw),
  ]));
}

async function commonsCandidate(page: Record<string, unknown>): Promise<MediaCandidate | null> {
  const title = text(page.title);
  const pageId = Number(page.pageid);
  const imageInfo = Array.isArray(page.imageinfo) ? page.imageinfo[0] as Record<string, unknown> | undefined : undefined;
  if (!title.startsWith("File:") || !Number.isInteger(pageId) || !imageInfo || !text(imageInfo.mime).startsWith("video/")) return null;
  const metadata = extMetadata(imageInfo.extmetadata);
  const licenseUrl = metadata.LicenseUrl || "";
  const playbackUrl = text(imageInfo.url);
  if (!/^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\//.test(playbackUrl)) return null;
  return {
    provider: "commons",
    sourceId: String(pageId),
    title: metadata.ObjectName || title.slice(5),
    description: metadata.ImageDescription || "",
    year: yearFrom(metadata.DateTimeOriginal || metadata.DateTime),
    genre: "Film",
    posterUrl: text(imageInfo.thumburl) || playbackUrl,
    sourceUrl: text(imageInfo.descriptionurl) || `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
    playbackUrl,
    playbackType: "file",
    licenseName: metadata.LicenseShortName || "",
    licenseUrl,
    attribution: metadata.Attribution || metadata.Artist || "",
    eligible: isApprovedLicense(licenseUrl),
  };
}

async function searchCommons(query: string, limit: number, fetcher: typeof fetch): Promise<MediaCandidate[]> {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("generator", "search");
  url.searchParams.set("gsrsearch", `filetype:video ${query}`);
  url.searchParams.set("gsrnamespace", "6");
  url.searchParams.set("gsrlimit", String(limit));
  url.searchParams.set("prop", "imageinfo");
  url.searchParams.set("iiprop", "url|mime|extmetadata");
  url.searchParams.set("iiurlwidth", "480");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");
  const response = await request(url.toString(), fetcher) as { query?: { pages?: Record<string, Record<string, unknown>> } };
  const pages = Object.values(response.query?.pages ?? {});
  const results: MediaCandidate[] = [];
  for (const page of pages) {
    try {
      const candidate = await commonsCandidate(page);
      if (candidate) results.push(candidate);
    } catch {
      continue;
    }
  }
  return results;
}

export async function searchMediaProvider(
  provider: MediaProvider,
  query: string,
  limit = 8,
  fetcher: typeof fetch = fetch,
): Promise<MediaCandidate[]> {
  const normalized = query.trim().replace(/\s+/g, " ");
  if (normalized.length < 2 || normalized.length > 100) throw new Error("Search terms must be 2–100 characters.");
  if (!Number.isInteger(limit) || limit < 1 || limit > 12) throw new Error("Result limit must be between 1 and 12.");
  return provider === "archive"
    ? searchArchive(normalized, limit, fetcher)
    : searchCommons(normalized, limit, fetcher);
}

export async function getProviderMedia(
  provider: MediaProvider,
  sourceId: string,
  fetcher: typeof fetch = fetch,
): Promise<MediaCandidate | null> {
  if (provider === "archive") {
    if (!/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(sourceId)) return null;
    return archiveCandidate({ identifier: sourceId }, fetcher);
  }
  if (!/^\d{1,15}$/.test(sourceId)) return null;
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("pageids", sourceId);
  url.searchParams.set("prop", "imageinfo");
  url.searchParams.set("iiprop", "url|mime|extmetadata");
  url.searchParams.set("iiurlwidth", "480");
  url.searchParams.set("format", "json");
  const response = await request(url.toString(), fetcher) as { query?: { pages?: Record<string, Record<string, unknown>> } };
  const page = Object.values(response.query?.pages ?? {})[0];
  return page ? commonsCandidate(page) : null;
}

export async function getYouTubeEmbedInfo(videoId: string, fetcher: typeof fetch = fetch): Promise<{ title: string; channel: string; sourceUrl: string }> {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw new Error("Invalid YouTube video ID.");
  const url = new URL("https://www.youtube.com/oembed");
  url.searchParams.set("url", `https://www.youtube.com/watch?v=${videoId}`);
  url.searchParams.set("format", "json");
  const response = await request(url.toString(), fetcher) as Record<string, unknown>;
  const title = text(response.title), channel = text(response.author_name);
  if (!title || !channel) throw new Error("YouTube did not return public embed metadata.");
  return { title, channel, sourceUrl: `https://www.youtube.com/watch?v=${videoId}` };
}
