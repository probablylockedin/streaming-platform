export type MediaProvider = "archive" | "commons";
export type MediaCandidate = {
  provider: MediaProvider;
  sourceId: string;
  title: string;
  description: string;
  year: number | null;
  duration: string;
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
export type MediaSearchPage = { results: MediaCandidate[]; page: number; total: number | null; hasMore: boolean; skipped: number; warnings: string[] };
type SearchOptions = { limit?: number; page?: number; fetcher?: typeof fetch };
export class MediaProviderError extends Error {}

const request = async (url: string, fetcher: typeof fetch): Promise<unknown> => {
  let response:Response;
  try{
    response=await fetcher(url,{signal:AbortSignal.timeout(12_000),headers:{"User-Agent":"LumenStreamingPrototype/1.0 (metadata lookup)"}});
  }catch(error){
    throw new MediaProviderError(error instanceof Error&&error.name==="TimeoutError"?"Media provider request timed out.":"Media provider network request failed.");
  }
  if (!response.ok) throw new MediaProviderError(`Media provider returned HTTP ${response.status}.`);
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
const durationFrom = (value: unknown): string => {
  const raw = text(value);
  if (!raw) return "";
  const clock = raw.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:\.\d+)?$/);
  if (clock) {
    const hours = Number(clock[1] ?? 0), minutes = Number(clock[2]);
    return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
  }
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds > 0) {
    const minutes = Math.round(seconds / 60);
    return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
  }
  return raw.slice(0, 30);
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
    duration: durationFrom(metadataItem.runtime || item.runtime),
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

async function searchArchive(query: string, limit: number, page: number, fetcher: typeof fetch): Promise<MediaSearchPage> {
  const phrase = `"${query.replace(/["\\]/g, " ").trim()}"`;
  const search = new URL("https://archive.org/advancedsearch.php");
  search.searchParams.set("q", `mediatype:movies AND title:${phrase}`);
  for (const field of ["identifier", "title", "description", "year", "subject", "creator", "licenseurl", "license"]) {
    search.searchParams.append("fl[]", field);
  }
  search.searchParams.set("rows", String(limit));
  search.searchParams.set("page", String(page));
  search.searchParams.set("output", "json");
  const response = await request(search.toString(), fetcher) as { response?: { docs?: Record<string, unknown>[]; numFound?: number } };
  const docs = response.response?.docs ?? [];
  const results: (MediaCandidate | null)[] = Array(docs.length).fill(null);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(3, docs.length) }, async () => {
    while (next < docs.length) {
      const index = next++;
      try { results[index] = await archiveCandidate(docs[index], fetcher); }
      catch { results[index] = null; }
    }
  }));
  const total = Number(response.response?.numFound ?? docs.length);
  return { results: results.filter((candidate): candidate is MediaCandidate => candidate !== null), page, total,
    hasMore: page * limit < total, skipped: docs.length - results.filter(Boolean).length, warnings: [] };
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
    duration: durationFrom(metadata.Duration || metadata.Length),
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

async function searchCommons(query: string, limit: number, page: number, fetcher: typeof fetch): Promise<MediaSearchPage> {
  const url = new URL("https://commons.wikimedia.org/w/api.php");
  url.searchParams.set("action", "query");
  url.searchParams.set("generator", "search");
  url.searchParams.set("gsrsearch", `filetype:video ${query}`);
  url.searchParams.set("gsrnamespace", "6");
  url.searchParams.set("gsrlimit", String(limit));
  url.searchParams.set("gsroffset", String((page - 1) * limit));
  url.searchParams.set("prop", "imageinfo");
  url.searchParams.set("iiprop", "url|mime|extmetadata");
  url.searchParams.set("iiurlwidth", "480");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");
  const response = await request(url.toString(), fetcher) as { query?: { pages?: Record<string, Record<string, unknown>> }; continue?: Record<string, unknown> };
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
  return { results, page, total: null, hasMore: Boolean(response.continue) || pages.length === limit, skipped: pages.length - results.length, warnings: [] };
}

export async function searchMediaProvider(
  provider: MediaProvider,
  query: string,
  { limit = 8, page = 1, fetcher = fetch }: SearchOptions = {},
): Promise<MediaSearchPage> {
  const normalized = query.trim().replace(/\s+/g, " ");
  if (normalized.length < 2 || normalized.length > 100) throw new Error("Search terms must be 2–100 characters.");
  if (!Number.isInteger(limit) || limit < 1 || limit > 12) throw new Error("Result limit must be between 1 and 12.");
  if (!Number.isInteger(page) || page < 1 || page > 1000) throw new Error("Page must be between 1 and 1000.");
  return provider === "archive"
    ? searchArchive(normalized, limit, page, fetcher)
    : searchCommons(normalized, limit, page, fetcher);
}

export async function searchAllMediaProviders(query: string, options: SearchOptions = {}): Promise<MediaSearchPage> {
  const [archiveResult, commonsResult] = await Promise.allSettled([
    searchMediaProvider("archive", query, options),
    searchMediaProvider("commons", query, options),
  ]);
  const archive=archiveResult.status==="fulfilled"?archiveResult.value:null;
  const commons=commonsResult.status==="fulfilled"?commonsResult.value:null;
  if(!archive&&!commons)throw new MediaProviderError("All configured providers are unavailable.");
  const unique = new Map<string, MediaCandidate>();
  for (const candidate of [...(archive?.results??[]), ...(commons?.results??[])]) {
    const key = `${candidate.title.toLocaleLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}|${candidate.year ?? ""}`;
    const existing = unique.get(key);
    if (!existing || Number(candidate.eligible) > Number(existing.eligible)
      || (candidate.eligible === existing.eligible && candidate.description.length > existing.description.length)) {
      unique.set(key, candidate);
    }
  }
  const results = [...unique.values()];
  return {
    results,
    page: archive?.page??commons!.page,
    total: !archive||!commons||archive.total===null||commons.total===null?null:archive.total+commons.total,
    hasMore: Boolean(archive?.hasMore||commons?.hasMore),
    skipped: (archive?.skipped??0)+(commons?.skipped??0)+(archive?.results.length??0)+(commons?.results.length??0)-results.length,
    warnings: [
      ...(!archive?["Internet Archive is temporarily unavailable."]:[]),
      ...(!commons?["Wikimedia Commons is temporarily unavailable."]:[]),
    ],
  };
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
