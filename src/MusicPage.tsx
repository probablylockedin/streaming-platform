import { useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Check,
  CloudUpload,
  Disc3,
  FolderPlus,
  Heart,
  Library,
  ListMusic,
  ListPlus,
  Maximize2,
  Minimize2,
  Music2,
  Pause,
  Play,
  Plus,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X
} from "lucide-react";

type User = { id: number; role: "member" | "admin" };
type Track = {
  id: number;
  userId: number | string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  durationSeconds: number;
  fileSize: number;
  visibility: "public" | "private";
  createdAt: string;
};
type Playlist = { id: number; name: string; description: string; tracks: Track[] };
type CuratedPlaylist = {
  id: string;
  name: string;
  description: string;
  kind: "artist" | "genre" | "album";
  tracks: Track[];
  preview?: boolean;
};
type SourceTrack = Track & { source: "public" | "private"; url: string };
type ConfirmAction =
  | { kind: "delete-playlist"; playlist: Playlist }
  | { kind: "delete-admin-public"; track: SourceTrack }
  | { kind: "delete-own-track"; track: SourceTrack };

const GENRES = [
  "Alternative",
  "Blues",
  "Classical",
  "Country",
  "Dance / Electronic",
  "Folk",
  "Hip-Hop / Rap",
  "Jazz",
  "Latin",
  "Metal",
  "Pop",
  "R&B / Soul",
  "Reggae",
  "Religious",
  "Rock",
  "Soundtrack",
  "World",
  "Other"
];

const api = async <T,>(url: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...init?.headers }
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({ error: "Something went wrong." }));
    throw new Error(body.error || "Something went wrong.");
  }
  return response.status === 204 ? (undefined as T) : response.json();
};

const formatTime = (seconds: number) =>
  Number.isFinite(seconds) && seconds > 0
    ? Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0")
    : "0:00";

const formatTotalDuration = (tracks: Track[]) => {
  const total = tracks.reduce((sum, t) => sum + (Number(t.durationSeconds) || 0), 0);
  if (total <= 0) return "";
  const hours = Math.floor(total / 3600);
  const mins = Math.max(1, Math.round((total % 3600) / 60));
  return hours > 0 ? `${hours} hr ${mins} min` : `${mins} min`;
};

const trackUrl = (track: Track) =>
  track.visibility === "public"
    ? "/api/music/stream/" + track.id
    : "/api/music/private-stream/" + track.id;

const artToneIndex = (seed: string) => {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 6;
};

const artMonogram = (title: string, artist: string) => {
  const clean = (title || artist || "L").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
};

export default function MusicPage({ user }: { user: User | null }) {
  const picker = useRef<HTMLInputElement>(null);
  const audio = useRef<HTMLAudioElement>(null);

  const [catalog, setCatalog] = useState<Track[]>([]);
  const [library, setLibrary] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [view, setView] = useState<"catalog" | "browse" | "library" | "playlist" | "curated">("catalog");
  const [selectedPlaylist, setSelectedPlaylist] = useState<number | null>(null);
  const [selectedCuratedId, setSelectedCuratedId] = useState<string | null>(null);

  const [current, setCurrent] = useState<SourceTrack | null>(null);
  const [queue, setQueue] = useState<SourceTrack[]>([]);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [lastVolume, setLastVolume] = useState(0.8);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);

  const [query, setQuery] = useState("");
  const [catalogGenre, setCatalogGenre] = useState("All");
  const [libraryScope, setLibraryScope] = useState<"all" | "saved" | "uploads">("all");
  const [busy, setBusy] = useState(false);
  const [uploadTarget, setUploadTarget] = useState<"public" | "private">("private");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Popups & Drawers
  const [communityFormOpen, setCommunityFormOpen] = useState(false);
  const [communityFile, setCommunityFile] = useState<File | null>(null);
  const [communityTitle, setCommunityTitle] = useState("");
  const [communityArtist, setCommunityArtist] = useState("");
  const [communityGenre, setCommunityGenre] = useState("");
  const [communityAlbum, setCommunityAlbum] = useState("");
  const [communityDuration, setCommunityDuration] = useState("");

  const [createPlaylistOpen, setCreatePlaylistOpen] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [newPlaylistDesc, setNewPlaylistDesc] = useState("");
  const [playlistModalBusy, setPlaylistModalBusy] = useState(false);

  const [playlistPickerTrack, setPlaylistPickerTrack] = useState<SourceTrack | null>(null);
  const [playlistPickerSearch, setPlaylistPickerSearch] = useState("");
  const [quickPlaylistName, setQuickPlaylistName] = useState("");

  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [queueOpen, setQueueOpen] = useState(false);
  const [expandedOpen, setExpandedOpen] = useState(false);

  const refresh = async () => {
    const publicData = await api<{ tracks: Track[] }>("/api/music/catalog");
    setCatalog(publicData.tracks);
    if (user) {
      const [personal, lists] = await Promise.all([
        api<{ tracks: Track[] }>("/api/music/library"),
        api<{ playlists: Playlist[] }>("/api/music/playlists")
      ]);
      setLibrary(personal.tracks);
      setPlaylists(lists.playlists);
    } else {
      setLibrary([]);
      setPlaylists([]);
    }
  };

  useEffect(() => {
    void refresh().catch(e => setError(e.message));
  }, [user?.id]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const asSource = (track: Track): SourceTrack => ({
    ...track,
    source: track.visibility,
    url: trackUrl(track)
  });

  const savedTrackIds = useMemo(() => new Set(library.map(t => t.id)), [library]);
  const activePlaylist = playlists.find(p => p.id === selectedPlaylist);

  const curatedPlaylists = useMemo<CuratedPlaylist[]>(() => {
    const groups: CuratedPlaylist[] = [];
    const collect = (kind: "artist" | "genre" | "album", value: (track: Track) => string) => {
      const buckets = new Map<string, { label: string; tracks: Track[] }>();
      catalog
        .filter(track => track.visibility === "public")
        .forEach(track => {
          const label = value(track).trim();
          if (!label) return;
          const key = label.toLocaleLowerCase();
          const bucket = buckets.get(key) || { label, tracks: [] };
          bucket.tracks.push(track);
          buckets.set(key, bucket);
        });
      buckets.forEach(bucket => {
        if (bucket.tracks.length < 5) return;
        const id = kind + ":" + bucket.label.toLocaleLowerCase();
        const name =
          kind === "artist"
            ? bucket.label + " Essentials"
            : kind === "genre"
            ? bucket.label + " Mix"
            : bucket.label;
        groups.push({
          id,
          name,
          kind,
          tracks: bucket.tracks,
          description:
            kind === "artist"
              ? "Community tracks by " + bucket.label
              : kind === "genre"
              ? "Community uploads in " + bucket.label
              : "Tracks from the " + bucket.label + " album"
        });
      });
    };
    collect("artist", track => track.artist);
    collect("genre", track => track.genre);
    collect("album", track => track.album);
    groups.sort((a, b) => b.tracks.length - a.tracks.length || a.name.localeCompare(b.name));
    groups.unshift({
      id: "temporary-design-preview",
      name: "Late Night Sessions",
      kind: "genre",
      preview: true,
      description: "Temporary design preview · sample tracks only",
      tracks: [
        { id: -101, userId: "preview", title: "Midnight Drive", artist: "The Northbound", album: "After Hours", genre: "Electronic", durationSeconds: 224, fileSize: 0, visibility: "public", createdAt: "" },
        { id: -102, userId: "preview", title: "City Lights", artist: "Mira Sol", album: "After Hours", genre: "Electronic", durationSeconds: 198, fileSize: 0, visibility: "public", createdAt: "" },
        { id: -103, userId: "preview", title: "Slow Motion", artist: "The Northbound", album: "After Hours", genre: "Electronic", durationSeconds: 246, fileSize: 0, visibility: "public", createdAt: "" },
        { id: -104, userId: "preview", title: "Blue Hour", artist: "Mira Sol", album: "After Hours", genre: "Electronic", durationSeconds: 211, fileSize: 0, visibility: "public", createdAt: "" },
        { id: -105, userId: "preview", title: "Last Train Home", artist: "Juniper Vale", album: "After Hours", genre: "Electronic", durationSeconds: 232, fileSize: 0, visibility: "public", createdAt: "" }
      ]
    });
    return groups;
  }, [catalog]);

  const activeCurated = curatedPlaylists.find(list => list.id === selectedCuratedId);

  const catalogGenres = useMemo(() => {
    const counts = new Map<string, number>();
    catalog.forEach(t => {
      const g = (t.genre || "").trim();
      if (g) counts.set(g, (counts.get(g) || 0) + 1);
    });
    const top = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 4)
      .map(([g]) => g);
    return top.length > 1 ? ["All", ...top] : [];
  }, [catalog]);

  const visibleTracks = useMemo<SourceTrack[]>(() => {
    let source: Track[] =
      view === "catalog"
        ? catalog
        : view === "library"
        ? library
        : view === "playlist"
        ? activePlaylist?.tracks || []
        : view === "curated"
        ? activeCurated?.tracks || []
        : [];

    if (view === "catalog" && catalogGenre !== "All") {
      source = source.filter(t => t.genre === catalogGenre);
    }
    if (view === "library") {
      if (libraryScope === "saved") source = source.filter(t => t.visibility === "public");
      if (libraryScope === "uploads") source = source.filter(t => t.visibility === "private");
    }

    const q = query.trim().toLowerCase();
    if (q) {
      source = source.filter(t =>
        (t.title + " " + t.artist + " " + t.album + " " + t.genre).toLowerCase().includes(q)
      );
    }
    return source.map(asSource);
  }, [view, catalog, library, activePlaylist, activeCurated, catalogGenre, libraryScope, query]);

  const upNextFromList = useMemo<SourceTrack[]>(() => {
    if (!visibleTracks.length) return [];
    if (!current) return visibleTracks.slice(0, 12);
    const idx = visibleTracks.findIndex(t => t.id === current.id && t.source === current.source);
    if (idx === -1) return visibleTracks.slice(0, 12);
    return visibleTracks.slice(idx + 1, idx + 13);
  }, [visibleTracks, current]);

  const play = (track: SourceTrack) => {
    setCurrent(track);
    setPlaying(true);
    setTime(0);
    setDuration(track.durationSeconds || 0);
  };

  useEffect(() => {
    if (!audio.current || !current) return;
    audio.current.src = current.url;
    audio.current.volume = volume;
    if (playing) void audio.current.play().catch(() => setPlaying(false));
  }, [current?.url]);

  useEffect(() => {
    if (!audio.current) return;
    audio.current.volume = volume;
    if (playing) void audio.current.play().catch(() => setPlaying(false));
    else audio.current.pause();
  }, [playing, volume]);

  const anyModalOpen =
    communityFormOpen ||
    createPlaylistOpen ||
    Boolean(playlistPickerTrack) ||
    Boolean(confirmAction) ||
    expandedOpen;

  useEffect(() => {
    if (!anyModalOpen && !queueOpen) return;
    const prev = anyModalOpen ? document.body.style.overflow : "";
    if (anyModalOpen) document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (communityFormOpen && !busy) setCommunityFormOpen(false);
      else if (createPlaylistOpen && !playlistModalBusy) setCreatePlaylistOpen(false);
      else if (playlistPickerTrack && !playlistModalBusy) setPlaylistPickerTrack(null);
      else if (confirmAction && !busy) setConfirmAction(null);
      else if (expandedOpen) setExpandedOpen(false);
      else if (queueOpen) setQueueOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      if (anyModalOpen) document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [
    anyModalOpen,
    queueOpen,
    communityFormOpen,
    createPlaylistOpen,
    playlistPickerTrack,
    confirmAction,
    expandedOpen,
    busy,
    playlistModalBusy
  ]);

  const selectFiles = async (files: FileList | null, target: "public" | "private") => {
    if (!files?.length) return;
    const file = files[0];
    if (target === "private" && !user) {
      setError("Sign in to upload music to your personal library.");
      return;
    }
    if (target === "public" && !user) {
      setError("Sign in to share music with everyone on Lumen.");
      return;
    }
    if (!file.type.startsWith("audio/")) {
      setError("Choose a supported audio file.");
      return;
    }
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const params = new URLSearchParams({ title: file.name.replace(/\.[^.]+$/, "") });
      const response = await fetch(
        (target === "public" ? "/api/music/community/upload" : "/api/music/upload") + "?" + params.toString(),
        {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-File-Name": encodeURIComponent(file.name),
            "X-Audio-Mime": file.type
          },
          body: file
        }
      );
      if (!response.ok) {
        const body = await response.json().catch(() => ({ error: "Upload failed." }));
        throw new Error(body.error || "Upload failed.");
      }
      await refresh();
      setView(target === "public" ? "catalog" : "library");
      setNotice(
        target === "public"
          ? "Published to Lumen Music for everyone."
          : "Saved to My Library. Available across all your devices."
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to upload music.");
    } finally {
      setBusy(false);
      if (picker.current) picker.current.value = "";
    }
  };

  const submitCommunityUpload = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!communityFile || !user) return;
    const match = communityDuration.trim().match(/^(\d{1,3}):([0-5]\d)$/);
    if (!match) {
      setError("Enter duration as minutes:seconds, for example 3:42.");
      return;
    }
    const seconds = Number(match[1]) * 60 + Number(match[2]);
    if (seconds < 1 || !communityTitle.trim() || !communityArtist.trim() || !communityGenre) {
      setError("Complete all required track details.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const params = new URLSearchParams({
        title: communityTitle.trim(),
        artist: communityArtist.trim(),
        genre: communityGenre,
        album: communityAlbum.trim(),
        durationSeconds: String(seconds)
      });
      const response = await fetch("/api/music/community/upload?" + params.toString(), {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/octet-stream",
          "X-File-Name": encodeURIComponent(communityFile.name),
          "X-Audio-Mime": communityFile.type
        },
        body: communityFile
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({ error: "Upload failed." }));
        throw new Error(body.error || "Upload failed.");
      }
      setCommunityFormOpen(false);
      setCommunityFile(null);
      await refresh();
      setView("catalog");
      setNotice("Published to Lumen Music for everyone.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to publish this track.");
    } finally {
      setBusy(false);
    }
  };

  const openCreatePlaylistModal = () => {
    if (!user) {
      setError("Sign in to create playlists.");
      return;
    }
    setError("");
    setNewPlaylistName("");
    setNewPlaylistDesc("");
    setCreatePlaylistOpen(true);
  };

  const submitCreatePlaylist = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !newPlaylistName.trim()) return;
    setPlaylistModalBusy(true);
    setError("");
    try {
      const data = await api<{ playlist: Playlist }>("/api/music/playlists", {
        method: "POST",
        body: JSON.stringify({
          name: newPlaylistName.trim(),
          description: newPlaylistDesc.trim()
        })
      });
      setPlaylists(old => [data.playlist, ...old]);
      setSelectedPlaylist(data.playlist.id);
      setView("playlist");
      setCreatePlaylistOpen(false);
      setNotice(`Created "${data.playlist.name}".`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create playlist.");
    } finally {
      setPlaylistModalBusy(false);
    }
  };

  const openPlaylistPicker = (track: SourceTrack) => {
    if (!user) {
      setError("Sign in to save tracks and organize playlists.");
      return;
    }
    setError("");
    setPlaylistPickerSearch("");
    setQuickPlaylistName("");
    setPlaylistPickerTrack(track);
  };

  const toggleTrackInPlaylist = async (playlist: Playlist, track: SourceTrack) => {
    const exists = playlist.tracks.some(t => t.id === track.id);
    setPlaylistModalBusy(true);
    try {
      if (exists) {
        await api("/api/music/playlists/" + playlist.id + "/tracks/" + track.id, {
          method: "DELETE"
        });
        setNotice(`Removed from "${playlist.name}".`);
      } else {
        await api("/api/music/playlists/" + playlist.id + "/tracks", {
          method: "POST",
          body: JSON.stringify({ trackId: track.id })
        });
        setNotice(`Added to "${playlist.name}".`);
      }
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update playlist.");
    } finally {
      setPlaylistModalBusy(false);
    }
  };

  const createPlaylistAndAddTrack = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user || !playlistPickerTrack || !quickPlaylistName.trim()) return;
    setPlaylistModalBusy(true);
    try {
      const data = await api<{ playlist: Playlist }>("/api/music/playlists", {
        method: "POST",
        body: JSON.stringify({ name: quickPlaylistName.trim() })
      });
      await api("/api/music/playlists/" + data.playlist.id + "/tracks", {
        method: "POST",
        body: JSON.stringify({ trackId: playlistPickerTrack.id })
      });
      await refresh();
      setQuickPlaylistName("");
      setNotice(`Added to new playlist "${data.playlist.name}".`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create playlist.");
    } finally {
      setPlaylistModalBusy(false);
    }
  };

  const toggleSaveLibrary = async (track: SourceTrack) => {
    if (!user) {
      setError("Sign in to save music to My Library.");
      return;
    }
    if (track.visibility === "private") return;
    const alreadySaved = savedTrackIds.has(track.id);
    try {
      if (alreadySaved) {
        await api("/api/music/library/" + track.id, { method: "DELETE" });
        setNotice("Removed from My Library.");
      } else {
        await api("/api/music/library/" + track.id, { method: "POST" });
        setNotice("Saved to My Library.");
      }
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update library.");
    }
  };

  const removeFromPlaylist = async (track: SourceTrack) => {
    if (!user || !activePlaylist) return;
    try {
      await api("/api/music/playlists/" + activePlaylist.id + "/tracks/" + track.id, {
        method: "DELETE"
      });
      await refresh();
      setNotice(`Removed from "${activePlaylist.name}".`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove track.");
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction) return;
    setBusy(true);
    setError("");
    try {
      if (confirmAction.kind === "delete-playlist") {
        await api("/api/music/playlists/" + confirmAction.playlist.id, { method: "DELETE" });
        setSelectedPlaylist(null);
        setView("library");
        await refresh();
        setNotice(`Deleted "${confirmAction.playlist.name}".`);
      } else if (confirmAction.kind === "delete-admin-public") {
        const track = confirmAction.track;
        await api("/api/admin/music/tracks/" + track.id, { method: "DELETE" });
        await refresh();
        if (current?.id === track.id && current?.source === track.source) {
          setCurrent(null);
          setPlaying(false);
        }
        setNotice("Removed track from Lumen Music.");
      } else if (confirmAction.kind === "delete-own-track") {
        const track = confirmAction.track;
        if (track.visibility === "public") {
          await api("/api/music/community/tracks/" + track.id, { method: "DELETE" });
        } else {
          await api("/api/music/tracks/" + track.id, { method: "DELETE" });
        }
        await refresh();
        if (current?.id === track.id && current?.source === track.source) {
          setCurrent(null);
          setPlaying(false);
        }
        setNotice("Track deleted.");
      }
      setConfirmAction(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not complete request.");
    } finally {
      setBusy(false);
    }
  };

  const addToQueue = (track: SourceTrack) => {
    setQueue(prev => [...prev, track]);
    setNotice(`Added "${track.title}" to Up Next.`);
  };

  const playFromQueueIndex = (index: number) => {
    const target = queue[index];
    if (!target) return;
    setQueue(prev => prev.slice(index + 1));
    play(target);
  };

  const next = () => {
    if (queue.length > 0) {
      const [upcoming, ...rest] = queue;
      setQueue(rest);
      play(upcoming);
      return;
    }
    if (!visibleTracks.length) return;
    const index = visibleTracks.findIndex(t => t.id === current?.id && t.source === current?.source);
    const target = shuffle
      ? visibleTracks[Math.floor(Math.random() * visibleTracks.length)]
      : visibleTracks[(index + 1 + visibleTracks.length) % visibleTracks.length];
    play(target);
  };

  const previous = () => {
    if (audio.current && time > 3) {
      audio.current.currentTime = 0;
      return;
    }
    if (!visibleTracks.length) return;
    const index = visibleTracks.findIndex(t => t.id === current?.id && t.source === current?.source);
    play(visibleTracks[(index - 1 + visibleTracks.length) % visibleTracks.length]);
  };

  const toggleHeroPlay = () => {
    if (!visibleTracks.length || activeCurated?.preview) return;
    const currentInView =
      current && visibleTracks.some(t => t.id === current.id && t.source === current.source);
    if (currentInView) {
      setPlaying(v => !v);
    } else {
      play(visibleTracks[0]);
    }
  };

  const playCollectionShuffled = () => {
    if (!visibleTracks.length || activeCurated?.preview) return;
    setShuffle(true);
    const pick = visibleTracks[Math.floor(Math.random() * visibleTracks.length)];
    play(pick);
  };

  const toggleMute = () => {
    if (volume > 0) {
      setLastVolume(volume);
      setVolume(0);
    } else {
      setVolume(lastVolume > 0.05 ? lastVolume : 0.8);
    }
  };

  const seekTo = (nextTime: number) => {
    if (audio.current) audio.current.currentTime = nextTime;
    setTime(nextTime);
  };

  const isCurrentInView =
    Boolean(current) && visibleTracks.some(t => t.id === current?.id && t.source === current?.source);
  const heroIsPlaying = isCurrentInView && playing;

  const seekPct = duration > 0 ? Math.min(100, Math.max(0, (time / duration) * 100)) : 0;
  const volPct = Math.min(100, Math.max(0, volume * 100));

  const heroMeta = (() => {
    if (view === "catalog") {
      const dur = formatTotalDuration(visibleTracks);
      return `${visibleTracks.length} ${visibleTracks.length === 1 ? "track" : "tracks"}${dur ? " · " + dur : ""}`;
    }
    if (view === "library") {
      const dur = formatTotalDuration(visibleTracks);
      return `${visibleTracks.length} ${visibleTracks.length === 1 ? "track" : "tracks"}${dur ? " · " + dur : ""}`;
    }
    if (view === "curated" && activeCurated) {
      if (activeCurated.preview) return "5 sample tracks · Design preview";
      const dur = formatTotalDuration(activeCurated.tracks);
      return `${activeCurated.tracks.length} tracks${dur ? " · " + dur : ""}`;
    }
    if (view === "playlist" && activePlaylist) {
      const dur = formatTotalDuration(activePlaylist.tracks);
      return `${activePlaylist.tracks.length} ${activePlaylist.tracks.length === 1 ? "track" : "tracks"}${dur ? " · " + dur : ""}`;
    }
    return "";
  })();

  const filteredModalPlaylists = playlists.filter(p =>
    p.name.toLowerCase().includes(playlistPickerSearch.trim().toLowerCase())
  );

  return (
    <main className="music-page">
      <div className="music-layout">
        <aside className="music-sidebar" aria-label="Music navigation">
          <div className="music-side-brand">
            <AudioLines size={15} />
            <span>LUMEN MUSIC</span>
          </div>

          <button
            className={view === "catalog" ? "music-side-item active" : "music-side-item"}
            onClick={() => {
              setView("catalog");
              setSelectedPlaylist(null);
              setSelectedCuratedId(null);
            }}
          >
            <CloudUpload size={16} />
            <span>Lumen Music</span>
          </button>

          <button
            className={view === "browse" || view === "curated" ? "music-side-item active" : "music-side-item"}
            onClick={() => {
              setView("browse");
              setSelectedCuratedId(null);
              setSelectedPlaylist(null);
              setQuery("");
            }}
          >
            <ListMusic size={16} />
            <span>Discover</span>
          </button>

          <button
            className={view === "library" ? "music-side-item active" : "music-side-item"}
            onClick={() => {
              setView("library");
              setSelectedPlaylist(null);
              setSelectedCuratedId(null);
            }}
          >
            <Library size={16} />
            <span>My Library</span>
            {user && library.length > 0 && (
              <span className="music-side-count">{library.length}</span>
            )}
          </button>

          <button
            className="music-side-item music-mobile-new-btn"
            onClick={openCreatePlaylistModal}
          >
            <Plus size={16} />
            <span>New playlist</span>
          </button>

          <div className="music-side-divider" />

          <div className="music-side-section">
            <span>YOUR PLAYLISTS</span>
            <button onClick={openCreatePlaylistModal} aria-label="Create playlist" title="New playlist">
              <Plus size={15} />
            </button>
          </div>

          <div className="music-side-playlists">
            {playlists.map(p => (
              <button
                key={p.id}
                className={view === "playlist" && selectedPlaylist === p.id ? "music-side-item active" : "music-side-item"}
                onClick={() => {
                  setView("playlist");
                  setSelectedPlaylist(p.id);
                  setSelectedCuratedId(null);
                }}
              >
                <span className={`music-side-tile music-art-tone-${artToneIndex(p.name)}`} aria-hidden="true">
                  {artMonogram(p.name, "PL")}
                </span>
                <span className="music-side-label">{p.name}</span>
                <span className="music-side-count">{p.tracks.length}</span>
              </button>
            ))}
            {user && playlists.length === 0 && (
              <button className="music-side-empty" onClick={openCreatePlaylistModal}>
                <Plus size={14} />
                <span>Create your first playlist</span>
              </button>
            )}
          </div>

          <p className="music-sidebar-note">
            Lumen Music is shared with everyone. My Library and playlists stay synced to your account.
          </p>
        </aside>

        <section className="music-main">
          {view === "browse" ? (
            <>
              <div className="music-discover-header">
                <div>
                  <span className="eyebrow">DISCOVER / CURATED COLLECTIONS</span>
                  <h1>Made for discovery</h1>
                  <p>Explore mixes and albums generated automatically from community uploads on Lumen.</p>
                </div>
              </div>

              {curatedPlaylists.length === 0 ? (
                <div className="curated-empty">
                  <div className="curated-empty-mark">
                    <ListMusic size={25} />
                  </div>
                  <h2>Your playlists are taking shape</h2>
                  <p>
                    Curated collections appear automatically as the community shares music. Each collection needs at least five matching tracks.
                  </p>
                </div>
              ) : (
                <section className="curated-playlists" aria-label="Curated playlists">
                  {(
                    [
                      { kind: "artist", title: "Artist essentials" },
                      { kind: "genre", title: "Mixes by genre" },
                      { kind: "album", title: "Community albums" }
                    ] as const
                  ).map(shelf => {
                    const items = curatedPlaylists.filter(list => list.kind === shelf.kind);
                    return items.length > 0 ? (
                      <div className="curated-shelf" key={shelf.kind}>
                        <div className="curated-shelf-heading">
                          <h2>{shelf.title}</h2>
                          <span>
                            {items.length} {items.length === 1 ? "collection" : "collections"}
                          </span>
                        </div>
                        <div className="curated-playlists-grid">
                          {items.map(list => (
                            <div
                              role="button"
                              tabIndex={0}
                              className={"curated-playlist-card curated-" + list.kind}
                              key={list.id}
                              onClick={() => {
                                setSelectedCuratedId(list.id);
                                setSelectedPlaylist(null);
                                setQuery("");
                                setView("curated");
                              }}
                              onKeyDown={e => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  setSelectedCuratedId(list.id);
                                  setSelectedPlaylist(null);
                                  setQuery("");
                                  setView("curated");
                                }
                              }}
                            >
                              <span className="curated-art" aria-hidden="true">
                                <span className="curated-art-orbit" />
                                <span className="curated-art-disc" />
                                <span className="curated-art-label">
                                  {list.preview ? "PREVIEW" : list.kind.toUpperCase()}
                                </span>
                              </span>
                              <span className="curated-card-copy">
                                <strong>{list.name}</strong>
                                <span>{list.preview ? "5 sample tracks" : list.tracks.length + " tracks"}</span>
                              </span>
                              <button
                                type="button"
                                className="curated-card-play"
                                aria-label={list.preview ? `Open ${list.name}` : `Play ${list.name}`}
                                onClick={e => {
                                  e.stopPropagation();
                                  setSelectedCuratedId(list.id);
                                  setSelectedPlaylist(null);
                                  setQuery("");
                                  setView("curated");
                                  if (!list.preview && list.tracks.length > 0) {
                                    play(asSource(list.tracks[0]));
                                  }
                                }}
                              >
                                <Play size={16} fill="currentColor" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null;
                  })}
                </section>
              )}
            </>
          ) : (
            <>
              <header className="music-hero">
                <div
                  className={`music-hero-art music-art-tone-${artToneIndex(
                    view === "playlist"
                      ? activePlaylist?.name || "Playlist"
                      : view === "curated"
                      ? activeCurated?.name || "Curated"
                      : view
                  )}`}
                  aria-hidden="true"
                >
                  {view === "playlist" && activePlaylist && activePlaylist.tracks.length >= 4 ? (
                    <div className="music-hero-mosaic">
                      {activePlaylist.tracks.slice(0, 4).map(t => (
                        <span key={t.id} className={`music-art-tone-${artToneIndex(t.title + t.artist)}`}>
                          {artMonogram(t.title, t.artist)}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <>
                      <span className="music-hero-ring" />
                      {view === "catalog" ? (
                        <AudioLines size={36} />
                      ) : view === "library" ? (
                        <Library size={34} />
                      ) : view === "curated" ? (
                        <Disc3 size={38} />
                      ) : (
                        <ListMusic size={36} />
                      )}
                    </>
                  )}
                </div>

                <div className="music-hero-copy">
                  <span className="eyebrow">
                    {view === "catalog"
                      ? "PUBLIC CATALOG · LUMEN MUSIC"
                      : view === "library"
                      ? "YOUR PRIVATE COLLECTION"
                      : view === "curated"
                      ? activeCurated?.preview
                        ? "DESIGN PREVIEW"
                        : "CURATED COLLECTION"
                      : "PERSONAL PLAYLIST"}
                  </span>
                  <h1>
                    {view === "catalog"
                      ? "Lumen Music"
                      : view === "library"
                      ? "My Library"
                      : view === "curated"
                      ? activeCurated?.name || "Curated playlist"
                      : activePlaylist?.name || "Playlist"}
                  </h1>
                  <p>
                    {view === "catalog"
                      ? "Stream lossless-feel community audio uploaded by listeners across Lumen."
                      : view === "library"
                      ? "Your personal uploads and saved tracks synced across every device."
                      : view === "curated"
                      ? activeCurated?.description || "A playlist built from community uploads."
                      : activePlaylist?.description || "Curated by you."}
                  </p>
                  <div className="music-hero-meta">{heroMeta}</div>

                  <div className="music-hero-actions">
                    <button
                      type="button"
                      className="primary-button music-hero-play"
                      disabled={!visibleTracks.length || !!activeCurated?.preview}
                      onClick={toggleHeroPlay}
                    >
                      {heroIsPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
                      <span>{heroIsPlaying ? "Pause" : "Play"}</span>
                    </button>

                    <button
                      type="button"
                      className="outline-button"
                      disabled={!visibleTracks.length || !!activeCurated?.preview}
                      onClick={playCollectionShuffled}
                    >
                      <Shuffle size={14} />
                      <span>Shuffle</span>
                    </button>

                    {view === "catalog" && user && (
                      <button
                        type="button"
                        className="outline-button"
                        disabled={busy}
                        onClick={() => {
                          setCommunityFile(null);
                          setCommunityTitle("");
                          setCommunityArtist("");
                          setCommunityGenre("");
                          setCommunityAlbum("");
                          setCommunityDuration("");
                          setError("");
                          setCommunityFormOpen(true);
                        }}
                      >
                        <Upload size={14} />
                        <span>Upload track</span>
                      </button>
                    )}

                    {view === "library" && user && (
                      <button
                        type="button"
                        className="outline-button"
                        disabled={busy}
                        onClick={() => {
                          setUploadTarget("private");
                          picker.current?.click();
                        }}
                      >
                        <Upload size={14} />
                        <span>{busy ? "Uploading…" : "Upload to Library"}</span>
                      </button>
                    )}

                    {view === "curated" && (
                      <button
                        type="button"
                        className="outline-button"
                        onClick={() => {
                          setView("browse");
                          setSelectedCuratedId(null);
                          setQuery("");
                        }}
                      >
                        All collections
                      </button>
                    )}

                    {view === "playlist" && activePlaylist && (
                      <button
                        type="button"
                        className="outline-button music-danger-outline"
                        onClick={() => setConfirmAction({ kind: "delete-playlist", playlist: activePlaylist })}
                      >
                        <Trash2 size={14} />
                        <span>Delete playlist</span>
                      </button>
                    )}
                  </div>
                </div>
              </header>

              <input
                ref={picker}
                className="music-file-input"
                type="file"
                accept="audio/*"
                onChange={e => {
                  if (e.target.files) void selectFiles(e.target.files, uploadTarget);
                }}
              />

              <div className="music-toolbar">
                <label className="music-search">
                  <Search size={15} />
                  <input
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder={
                      view === "catalog" ? "Filter catalog by title, artist, album…" : "Filter tracks…"
                    }
                    aria-label="Search music"
                  />
                  {query && (
                    <button
                      type="button"
                      className="music-search-clear"
                      onClick={() => setQuery("")}
                      aria-label="Clear search"
                    >
                      <X size={13} />
                    </button>
                  )}
                </label>

                <div className="music-toolbar-right">
                  {view === "catalog" && catalogGenres.length > 0 && (
                    <div className="music-filter-tabs" role="tablist" aria-label="Filter by genre">
                      {catalogGenres.map(g => (
                        <button
                          key={g}
                          type="button"
                          className={catalogGenre === g ? "active" : ""}
                          onClick={() => setCatalogGenre(g)}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  )}

                  {view === "library" && user && (
                    <div className="music-filter-tabs" role="tablist" aria-label="Filter library">
                      {(
                        [
                          { id: "all", label: "All" },
                          { id: "saved", label: "Saved" },
                          { id: "uploads", label: "Uploads" }
                        ] as const
                      ).map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          className={libraryScope === tab.id ? "active" : ""}
                          onClick={() => setLibraryScope(tab.id)}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <span className="music-track-count">
                    {visibleTracks.length} {visibleTracks.length === 1 ? "track" : "tracks"}
                  </span>
                </div>
              </div>
            </>
          )}

          {error && (
            <div className="music-message error" role="alert">
              <span>{error}</span>
              <button type="button" onClick={() => setError("")} aria-label="Dismiss error">
                <X size={14} />
              </button>
            </div>
          )}

          {notice && (
            <div className="music-message" role="status">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice("")} aria-label="Dismiss notice">
                <X size={14} />
              </button>
            </div>
          )}

          {view !== "browse" && (
            <div className="music-library-panel">
              {visibleTracks.length > 0 ? (
                <>
                  <div className="music-list-heading">
                    <span>#</span>
                    <span>Title</span>
                    <span>Album</span>
                    <span>Genre</span>
                    <span>Time</span>
                    <span />
                  </div>

                  {visibleTracks.map((track, idx) => {
                    const isSelected = current?.id === track.id && current?.source === track.source;
                    const isSaved = savedTrackIds.has(track.id);
                    const tone = artToneIndex(track.title + track.artist);
                    const canDeleteOwnPublic =
                      track.visibility === "public" &&
                      view === "catalog" &&
                      user &&
                      user.role !== "admin" &&
                      Number(track.userId) === Number(user.id);
                    const canAdminDeletePublic =
                      !activeCurated?.preview &&
                      track.visibility === "public" &&
                      view === "catalog" &&
                      user?.role === "admin";
                    const canDeletePrivate =
                      !activeCurated?.preview &&
                      track.visibility === "private" &&
                      view === "library" &&
                      Boolean(user);

                    return (
                      <div
                        className={isSelected ? "music-track selected" : "music-track"}
                        key={track.visibility + "-" + track.id}
                      >
                        <button
                          type="button"
                          className="music-track-play"
                          disabled={!!activeCurated?.preview}
                          onClick={() => (isSelected ? setPlaying(v => !v) : play(track))}
                          aria-label={isSelected && playing ? `Pause ${track.title}` : `Play ${track.title}`}
                        >
                          <span className="music-track-index">{idx + 1}</span>
                          {isSelected && playing && (
                            <span className="music-eq" aria-hidden="true">
                              <i />
                              <i />
                              <i />
                            </span>
                          )}
                          <span className="music-track-hover-icon">
                            {isSelected && playing ? (
                              <Pause size={14} fill="currentColor" />
                            ) : (
                              <Play size={14} fill="currentColor" />
                            )}
                          </span>
                        </button>

                        <button
                          type="button"
                          className="music-track-title-cell"
                          disabled={!!activeCurated?.preview}
                          onClick={() => (isSelected ? setPlaying(v => !v) : play(track))}
                        >
                          <span className={`music-track-art music-art-tone-${tone}`} aria-hidden="true">
                            {artMonogram(track.title, track.artist)}
                          </span>
                          <span className="music-track-name">
                            <strong>{track.title}</strong>
                            <small>
                              {track.artist || "Unknown artist"} ·{" "}
                              {track.visibility === "public" ? "Lumen Music" : "Private upload"}
                            </small>
                          </span>
                        </button>

                        <span className="music-track-album">{track.album || "Single"}</span>
                        <span className="music-track-genre">{track.genre || "Audio"}</span>
                        <span className="music-track-duration">{formatTime(track.durationSeconds)}</span>

                        <div className="music-track-actions">
                          {!activeCurated?.preview && user && track.visibility === "public" && (
                            <button
                              type="button"
                              className={isSaved ? "saved" : ""}
                              title={isSaved ? "Saved in My Library" : "Save to My Library"}
                              aria-label={isSaved ? "Remove from My Library" : "Save to My Library"}
                              onClick={() => void toggleSaveLibrary(track)}
                            >
                              <Heart size={15} fill={isSaved ? "currentColor" : "none"} />
                            </button>
                          )}

                          {!activeCurated?.preview && (
                            <button
                              type="button"
                              title="Add to Up Next queue"
                              aria-label="Add to queue"
                              onClick={() => addToQueue(track)}
                            >
                              <ListPlus size={15} />
                            </button>
                          )}

                          {!activeCurated?.preview && user && (
                            <button
                              type="button"
                              title="Add to playlist"
                              aria-label="Add to playlist"
                              onClick={() => openPlaylistPicker(track)}
                            >
                              <FolderPlus size={15} />
                            </button>
                          )}

                          {!activeCurated?.preview && view === "playlist" && (
                            <button
                              type="button"
                              title="Remove from playlist"
                              aria-label="Remove from playlist"
                              onClick={() => void removeFromPlaylist(track)}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}

                          {canDeletePrivate && (
                            <button
                              type="button"
                              title="Delete my upload"
                              aria-label="Delete my upload"
                              onClick={() => setConfirmAction({ kind: "delete-own-track", track })}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}

                          {canAdminDeletePublic && (
                            <button
                              type="button"
                              title="Remove from public catalog"
                              aria-label="Remove from public catalog"
                              onClick={() => setConfirmAction({ kind: "delete-admin-public", track })}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}

                          {canDeleteOwnPublic && (
                            <button
                              type="button"
                              title="Delete your published upload"
                              aria-label="Delete your published upload"
                              onClick={() => setConfirmAction({ kind: "delete-own-track", track })}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </>
              ) : (
                <div className="music-empty">
                  <div className="music-empty-art">
                    <Disc3 size={28} />
                  </div>
                  <h2>
                    {query
                      ? "No matching tracks"
                      : view === "catalog"
                      ? "The Lumen catalog is ready for music"
                      : view === "playlist"
                      ? "This playlist is empty"
                      : "Your library is empty"}
                  </h2>
                  <p>
                    {query
                      ? "Try adjusting your search or filter to find what you want to listen to."
                      : view === "catalog"
                      ? "Music shared by the Lumen community appears here for everyone to discover."
                      : view === "playlist"
                      ? "Use the playlist icon on any track in Lumen Music or My Library to add songs here."
                      : "Upload your own audio or save tracks from Lumen Music."}
                  </p>
                  {!query && view === "library" && user && (
                    <button
                      type="button"
                      className="primary-button"
                      onClick={() => {
                        setUploadTarget("private");
                        picker.current?.click();
                      }}
                    >
                      <Upload size={15} /> Upload to My Library
                    </button>
                  )}
                  {!query && view === "catalog" && user && (
                    <button
                      type="button"
                      className="primary-button"
                      onClick={() => {
                        setCommunityFile(null);
                        setCommunityTitle("");
                        setCommunityArtist("");
                        setCommunityGenre("");
                        setCommunityAlbum("");
                        setCommunityDuration("");
                        setError("");
                        setCommunityFormOpen(true);
                      }}
                    >
                      <Upload size={15} /> Upload to Lumen Music
                    </button>
                  )}
                  {!query && view === "library" && !user && (
                    <p>Sign in to create your personal music library.</p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Obsidian Player Dock */}
      <div className="music-player-bar">
        <div
          className="music-mobile-progress"
          style={{ width: `${seekPct}%` }}
          aria-hidden="true"
        />

        <div className="music-now-playing">
          <button
            type="button"
            className={`music-mini-art ${current ? `music-art-tone-${artToneIndex(current.title + current.artist)}` : ""}`}
            onClick={() => current && setExpandedOpen(true)}
            disabled={!current}
            aria-label={current ? "Expand Now Playing" : "No track selected"}
          >
            {current ? (
              <span>{artMonogram(current.title, current.artist)}</span>
            ) : (
              <Music2 size={18} />
            )}
          </button>

          <button
            type="button"
            className="music-now-copy"
            onClick={() => current && setExpandedOpen(true)}
            disabled={!current}
          >
            <strong>{current?.title || "Nothing playing"}</strong>
            <span>
              {current
                ? `${current.artist || "Unknown artist"} · ${
                    current.visibility === "public" ? "Lumen Music" : "My Library"
                  }`
                : "Choose any track to start listening"}
            </span>
          </button>

          {current && user && current.visibility === "public" && (
            <button
              type="button"
              className={`music-dock-icon ${savedTrackIds.has(current.id) ? "active" : ""}`}
              onClick={() => void toggleSaveLibrary(current)}
              aria-label={savedTrackIds.has(current.id) ? "Remove from Library" : "Save to Library"}
              title={savedTrackIds.has(current.id) ? "Saved in My Library" : "Save to My Library"}
            >
              <Heart size={15} fill={savedTrackIds.has(current.id) ? "currentColor" : "none"} />
            </button>
          )}

          {current && user && (
            <button
              type="button"
              className="music-dock-icon music-dock-playlist-btn"
              onClick={() => openPlaylistPicker(current)}
              aria-label="Add current track to playlist"
              title="Add to playlist"
            >
              <FolderPlus size={15} />
            </button>
          )}
        </div>

        <div className="music-controls">
          <div className="music-control-buttons">
            <button
              type="button"
              disabled={!visibleTracks.length}
              className={shuffle ? "enabled" : ""}
              onClick={() => setShuffle(v => !v)}
              aria-label="Shuffle"
              title="Shuffle"
            >
              <Shuffle size={15} />
            </button>
            <button
              type="button"
              disabled={!visibleTracks.length}
              onClick={previous}
              aria-label="Previous track"
            >
              <SkipBack size={17} fill="currentColor" />
            </button>
            <button
              type="button"
              className="music-play-button"
              disabled={!current}
              onClick={() => setPlaying(v => !v)}
              aria-label={playing ? "Pause" : "Play"}
            >
              {playing ? (
                <Pause size={16} fill="currentColor" />
              ) : (
                <Play size={16} fill="currentColor" />
              )}
            </button>
            <button
              type="button"
              disabled={!visibleTracks.length && queue.length === 0}
              onClick={next}
              aria-label="Next track"
            >
              <SkipForward size={17} fill="currentColor" />
            </button>
            <button
              type="button"
              disabled={!current}
              className={repeat ? "enabled" : ""}
              onClick={() => setRepeat(v => !v)}
              aria-label="Repeat track"
              title="Repeat track"
            >
              <Repeat size={15} />
            </button>
          </div>

          <div className="music-seek-row">
            <span>{formatTime(time)}</span>
            <input
              aria-label="Seek"
              type="range"
              min="0"
              max={duration || 0}
              step="1"
              value={Math.min(time, duration || 0)}
              disabled={!duration}
              style={{ ["--range-pct" as string]: `${seekPct}%` }}
              onChange={e => seekTo(Number(e.target.value))}
            />
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        <div className="music-dock-right">
          <button
            type="button"
            className={`music-dock-icon music-queue-toggle ${queueOpen ? "active" : ""}`}
            onClick={() => setQueueOpen(v => !v)}
            aria-label="Toggle playback queue"
            title="Up Next queue"
          >
            <ListMusic size={16} />
            {queue.length > 0 && <span className="music-queue-badge">{queue.length}</span>}
          </button>

          <button
            type="button"
            className="music-dock-icon music-expand-toggle"
            disabled={!current}
            onClick={() => current && setExpandedOpen(true)}
            aria-label="Open full player"
            title="Expanded player"
          >
            <Maximize2 size={15} />
          </button>

          <div className="music-volume">
            <button
              type="button"
              className="music-dock-icon"
              onClick={toggleMute}
              aria-label={volume === 0 ? "Unmute" : "Mute"}
              title={volume === 0 ? "Unmute" : "Mute"}
            >
              {volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
            <input
              aria-label="Volume"
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={volume}
              style={{ ["--range-pct" as string]: `${volPct}%` }}
              onChange={e => setVolume(Number(e.target.value))}
            />
          </div>
        </div>
      </div>

      {/* Up Next Queue Drawer */}
      {queueOpen && (
        <aside className="music-queue-drawer" aria-label="Up Next queue">
          <div className="music-queue-header">
            <div>
              <span className="eyebrow">PLAYBACK QUEUE</span>
              <h2>Up Next</h2>
            </div>
            <button
              type="button"
              className="music-popup-close"
              onClick={() => setQueueOpen(false)}
              aria-label="Close queue"
            >
              <X size={16} />
            </button>
          </div>

          <div className="music-queue-body">
            {current && (
              <div className="music-queue-section">
                <span className="music-queue-label">Now playing</span>
                <div className="music-queue-item current">
                  <span className={`music-track-art music-art-tone-${artToneIndex(current.title + current.artist)}`}>
                    {artMonogram(current.title, current.artist)}
                  </span>
                  <div className="music-queue-item-copy">
                    <strong>{current.title}</strong>
                    <small>{current.artist || "Unknown artist"}</small>
                  </div>
                  <span className="music-eq" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                </div>
              </div>
            )}

            <div className="music-queue-section">
              <div className="music-queue-section-head">
                <span className="music-queue-label">Queued manually ({queue.length})</span>
                {queue.length > 0 && (
                  <button type="button" className="music-queue-clear" onClick={() => setQueue([])}>
                    Clear
                  </button>
                )}
              </div>
              {queue.length > 0 ? (
                queue.map((t, i) => (
                  <div className="music-queue-item" key={`${t.id}-${i}`}>
                    <button
                      type="button"
                      className="music-queue-item-main"
                      onClick={() => playFromQueueIndex(i)}
                    >
                      <span className={`music-track-art music-art-tone-${artToneIndex(t.title + t.artist)}`}>
                        {artMonogram(t.title, t.artist)}
                      </span>
                      <span className="music-queue-item-copy">
                        <strong>{t.title}</strong>
                        <small>{t.artist || "Unknown artist"}</small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="music-queue-remove"
                      aria-label={`Remove ${t.title} from queue`}
                      onClick={() => setQueue(prev => prev.filter((_, idx) => idx !== i))}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))
              ) : (
                <p className="music-queue-empty">Add songs with the queue icon to play them next.</p>
              )}
            </div>

            {upNextFromList.length > 0 && (
              <div className="music-queue-section">
                <span className="music-queue-label">Next from current view</span>
                {upNextFromList.map(t => (
                  <div className="music-queue-item" key={"next-" + t.id}>
                    <button
                      type="button"
                      className="music-queue-item-main"
                      disabled={!!activeCurated?.preview}
                      onClick={() => play(t)}
                    >
                      <span className={`music-track-art music-art-tone-${artToneIndex(t.title + t.artist)}`}>
                        {artMonogram(t.title, t.artist)}
                      </span>
                      <span className="music-queue-item-copy">
                        <strong>{t.title}</strong>
                        <small>{t.artist || "Unknown artist"}</small>
                      </span>
                    </button>
                    <span className="music-queue-dur">{formatTime(t.durationSeconds)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Expanded Now Playing Modal (Tidal / Spotify Focus Mode) */}
      {expandedOpen && current && (
        <div
          className="music-popup-backdrop"
          onMouseDown={e => {
            if (e.target === e.currentTarget) setExpandedOpen(false);
          }}
        >
          <section className="music-expanded-modal" role="dialog" aria-modal="true" aria-label="Now Playing">
            <div className="music-expanded-topbar">
              <div>
                <span className="eyebrow">NOW PLAYING</span>
                <strong>{current.visibility === "public" ? "Lumen Music" : "My Library"}</strong>
              </div>
              <button
                type="button"
                className="music-popup-close"
                onClick={() => setExpandedOpen(false)}
                aria-label="Minimize player"
              >
                <Minimize2 size={16} />
              </button>
            </div>

            <div className="music-expanded-grid">
              <div className="music-expanded-stage">
                <div
                  className={`music-expanded-art music-art-tone-${artToneIndex(current.title + current.artist)}`}
                >
                  <span className="music-hero-ring" aria-hidden="true" />
                  <span>{artMonogram(current.title, current.artist)}</span>
                </div>

                <div className="music-expanded-meta">
                  <div className="music-expanded-titles">
                    <h2>{current.title}</h2>
                    <p>
                      {current.artist || "Unknown artist"}
                      {current.album ? ` · ${current.album}` : ""}
                      {current.genre ? ` · ${current.genre}` : ""}
                    </p>
                  </div>

                  {user && (
                    <div className="music-expanded-pills">
                      {current.visibility === "public" && (
                        <button
                          type="button"
                          className="outline-button"
                          onClick={() => void toggleSaveLibrary(current)}
                        >
                          <Heart size={14} fill={savedTrackIds.has(current.id) ? "currentColor" : "none"} />
                          <span>{savedTrackIds.has(current.id) ? "Saved" : "Save"}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        className="outline-button"
                        onClick={() => {
                          setExpandedOpen(false);
                          openPlaylistPicker(current);
                        }}
                      >
                        <FolderPlus size={14} />
                        <span>Add to playlist</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="music-expanded-seek">
                  <input
                    aria-label="Seek expanded player"
                    type="range"
                    min="0"
                    max={duration || 0}
                    step="1"
                    value={Math.min(time, duration || 0)}
                    disabled={!duration}
                    style={{ ["--range-pct" as string]: `${seekPct}%` }}
                    onChange={e => seekTo(Number(e.target.value))}
                  />
                  <div className="music-expanded-times">
                    <span>{formatTime(time)}</span>
                    <span>{formatTime(duration)}</span>
                  </div>
                </div>

                <div className="music-expanded-controls">
                  <button
                    type="button"
                    disabled={!visibleTracks.length}
                    className={shuffle ? "enabled" : ""}
                    onClick={() => setShuffle(v => !v)}
                    aria-label="Shuffle"
                  >
                    <Shuffle size={18} />
                  </button>
                  <button type="button" disabled={!visibleTracks.length} onClick={previous} aria-label="Previous">
                    <SkipBack size={22} fill="currentColor" />
                  </button>
                  <button
                    type="button"
                    className="music-expanded-play"
                    onClick={() => setPlaying(v => !v)}
                    aria-label={playing ? "Pause" : "Play"}
                  >
                    {playing ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
                  </button>
                  <button
                    type="button"
                    disabled={!visibleTracks.length && queue.length === 0}
                    onClick={next}
                    aria-label="Next"
                  >
                    <SkipForward size={22} fill="currentColor" />
                  </button>
                  <button
                    type="button"
                    className={repeat ? "enabled" : ""}
                    onClick={() => setRepeat(v => !v)}
                    aria-label="Repeat"
                  >
                    <Repeat size={18} />
                  </button>
                </div>

                <div className="music-expanded-volume">
                  <button
                    type="button"
                    className="music-dock-icon"
                    onClick={toggleMute}
                    aria-label={volume === 0 ? "Unmute" : "Mute"}
                  >
                    {volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
                  </button>
                  <input
                    aria-label="Volume expanded player"
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={volume}
                    style={{ ["--range-pct" as string]: `${volPct}%` }}
                    onChange={e => setVolume(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="music-expanded-queue">
                <h3>Up Next</h3>
                <div className="music-expanded-queue-list">
                  {queue.map((t, i) => (
                    <button
                      type="button"
                      className="music-queue-item-main"
                      key={`exp-q-${t.id}-${i}`}
                      onClick={() => playFromQueueIndex(i)}
                    >
                      <span className={`music-track-art music-art-tone-${artToneIndex(t.title + t.artist)}`}>
                        {artMonogram(t.title, t.artist)}
                      </span>
                      <span className="music-queue-item-copy">
                        <strong>{t.title}</strong>
                        <small>{t.artist || "Unknown artist"} · Queued</small>
                      </span>
                      <span className="music-queue-dur">{formatTime(t.durationSeconds)}</span>
                    </button>
                  ))}
                  {upNextFromList.map(t => (
                    <button
                      type="button"
                      className="music-queue-item-main"
                      key={`exp-next-${t.id}`}
                      onClick={() => play(t)}
                    >
                      <span className={`music-track-art music-art-tone-${artToneIndex(t.title + t.artist)}`}>
                        {artMonogram(t.title, t.artist)}
                      </span>
                      <span className="music-queue-item-copy">
                        <strong>{t.title}</strong>
                        <small>{t.artist || "Unknown artist"}</small>
                      </span>
                      <span className="music-queue-dur">{formatTime(t.durationSeconds)}</span>
                    </button>
                  ))}
                  {queue.length === 0 && upNextFromList.length === 0 && (
                    <p className="music-queue-empty">Nothing else queued in this list.</p>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* Create Playlist Modal */}
      {createPlaylistOpen && (
        <div
          className="music-popup-backdrop"
          onMouseDown={e => {
            if (e.target === e.currentTarget && !playlistModalBusy) setCreatePlaylistOpen(false);
          }}
        >
          <form
            className="music-popup-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-playlist-title"
            onSubmit={submitCreatePlaylist}
          >
            <div className="music-popup-header">
              <div>
                <span className="eyebrow">PLAYLISTS</span>
                <h2 id="create-playlist-title">Create playlist</h2>
              </div>
              <button
                type="button"
                className="music-popup-close"
                disabled={playlistModalBusy}
                onClick={() => setCreatePlaylistOpen(false)}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            <div className="music-popup-fields">
              <label>
                Playlist name <em>Required</em>
                <input
                  required
                  autoFocus
                  maxLength={80}
                  value={newPlaylistName}
                  onChange={e => setNewPlaylistName(e.target.value)}
                  placeholder="e.g. Late Night Mix"
                />
              </label>
              <label>
                Description <span className="community-optional">Optional</span>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={newPlaylistDesc}
                  onChange={e => setNewPlaylistDesc(e.target.value)}
                  placeholder="Add a short note for this collection"
                />
              </label>
            </div>

            <div className="music-popup-actions">
              <button
                type="button"
                className="outline-button"
                disabled={playlistModalBusy}
                onClick={() => setCreatePlaylistOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={playlistModalBusy || !newPlaylistName.trim()}
              >
                {playlistModalBusy ? "Creating…" : "Create playlist"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add to Playlist Picker Modal */}
      {playlistPickerTrack && (
        <div
          className="music-popup-backdrop"
          onMouseDown={e => {
            if (e.target === e.currentTarget && !playlistModalBusy) setPlaylistPickerTrack(null);
          }}
        >
          <div
            className="music-popup-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="picker-modal-title"
          >
            <div className="music-popup-header">
              <div>
                <span className="eyebrow">ADD TO PLAYLIST</span>
                <h2 id="picker-modal-title">{playlistPickerTrack.title}</h2>
                <p>{playlistPickerTrack.artist || "Unknown artist"}</p>
              </div>
              <button
                type="button"
                className="music-popup-close"
                disabled={playlistModalBusy}
                onClick={() => setPlaylistPickerTrack(null)}
                aria-label="Close modal"
              >
                <X size={16} />
              </button>
            </div>

            {playlists.length > 4 && (
              <label className="music-popup-search">
                <Search size={14} />
                <input
                  value={playlistPickerSearch}
                  onChange={e => setPlaylistPickerSearch(e.target.value)}
                  placeholder="Find a playlist…"
                />
              </label>
            )}

            <div className="music-picker-list">
              {filteredModalPlaylists.map(list => {
                const included = list.tracks.some(t => t.id === playlistPickerTrack.id);
                return (
                  <button
                    type="button"
                    key={list.id}
                    className={`music-picker-row ${included ? "included" : ""}`}
                    disabled={playlistModalBusy}
                    onClick={() => void toggleTrackInPlaylist(list, playlistPickerTrack)}
                  >
                    <span className={`music-track-art music-art-tone-${artToneIndex(list.name)}`}>
                      {artMonogram(list.name, "PL")}
                    </span>
                    <span className="music-picker-row-copy">
                      <strong>{list.name}</strong>
                      <small>
                        {list.tracks.length} {list.tracks.length === 1 ? "track" : "tracks"}
                      </small>
                    </span>
                    <span className={`music-picker-check ${included ? "checked" : ""}`}>
                      {included ? <Check size={14} /> : <Plus size={14} />}
                    </span>
                  </button>
                );
              })}

              {playlists.length === 0 && (
                <p className="music-queue-empty">You do not have any playlists yet. Create one below.</p>
              )}
            </div>

            <form className="music-picker-quick-create" onSubmit={createPlaylistAndAddTrack}>
              <input
                maxLength={80}
                value={quickPlaylistName}
                onChange={e => setQuickPlaylistName(e.target.value)}
                placeholder="New playlist name…"
              />
              <button
                type="submit"
                className="primary-button"
                disabled={playlistModalBusy || !quickPlaylistName.trim()}
              >
                Create & add
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmAction && (
        <div
          className="music-popup-backdrop"
          onMouseDown={e => {
            if (e.target === e.currentTarget && !busy) setConfirmAction(null);
          }}
        >
          <div className="music-popup-card music-confirm-card" role="dialog" aria-modal="true">
            <div className="music-popup-header">
              <div>
                <span className="eyebrow">CONFIRM REMOVAL</span>
                <h2>
                  {confirmAction.kind === "delete-playlist"
                    ? `Delete "${confirmAction.playlist.name}"?`
                    : `Delete "${confirmAction.track.title}"?`}
                </h2>
                <p>
                  {confirmAction.kind === "delete-playlist"
                    ? "This removes the playlist from your library. Tracks inside remain available."
                    : confirmAction.kind === "delete-admin-public"
                    ? "This removes the track from Lumen Music for all listeners."
                    : "This permanently deletes your uploaded audio file."}
                </p>
              </div>
              <button
                type="button"
                className="music-popup-close"
                disabled={busy}
                onClick={() => setConfirmAction(null)}
                aria-label="Close dialog"
              >
                <X size={16} />
              </button>
            </div>

            <div className="music-popup-actions">
              <button
                type="button"
                className="outline-button"
                disabled={busy}
                onClick={() => setConfirmAction(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="music-confirm-danger"
                disabled={busy}
                onClick={() => void executeConfirmedAction()}
              >
                {busy ? "Removing…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Community Upload Modal */}
      {communityFormOpen && (
        <div
          className="community-upload-backdrop"
          onMouseDown={e => {
            if (e.target === e.currentTarget && !busy) setCommunityFormOpen(false);
          }}
        >
          <form
            className="community-upload-form"
            role="dialog"
            aria-modal="true"
            aria-labelledby="community-upload-title"
            onSubmit={submitCommunityUpload}
          >
            <div className="community-upload-heading">
              <div>
                <span className="eyebrow">LUMEN MUSIC / COMMUNITY</span>
                <h2 id="community-upload-title">Share your music</h2>
                <p>Add a track to the community catalog for everyone on Lumen.</p>
              </div>
              <button
                type="button"
                className="community-upload-close"
                onClick={() => setCommunityFormOpen(false)}
                aria-label="Close upload form"
                disabled={busy}
              >
                <X size={16} />
              </button>
            </div>

            <div className="community-upload-section">
              <div className="community-section-heading">
                <span className="community-step">01</span>
                <div>
                  <strong>Audio file</strong>
                  <small>Select the track you want to publish.</small>
                </div>
              </div>
              <label className={"community-file-picker" + (communityFile ? " has-file" : "")}>
                <span className="community-file-icon">
                  <Upload size={18} />
                </span>
                <span className="community-file-copy">
                  <strong>{communityFile ? communityFile.name : "Choose an audio file"}</strong>
                  <small>
                    {communityFile
                      ? "Ready to upload"
                      : "MP3, WAV, FLAC and other supported formats · Up to 100 MB"}
                  </small>
                </span>
                <span className="community-file-action">
                  {communityFile ? "Change file" : "Browse files"}
                </span>
                <input
                  type="file"
                  accept="audio/*"
                  required
                  onChange={e => {
                    const file = e.target.files?.[0] || null;
                    setCommunityFile(file);
                    if (file && !communityTitle) setCommunityTitle(file.name.replace(/\.[^.]+$/, ""));
                  }}
                />
              </label>
            </div>

            <div className="community-upload-section community-details-section">
              <div className="community-section-heading">
                <span className="community-step">02</span>
                <div>
                  <strong>Track information</strong>
                  <small>Help listeners identify and discover your music.</small>
                </div>
              </div>
              <div className="community-upload-fields">
                <label>
                  Track title <em>Required</em>
                  <input
                    required
                    maxLength={180}
                    value={communityTitle}
                    onChange={e => setCommunityTitle(e.target.value)}
                    placeholder="Enter track title"
                  />
                </label>
                <label>
                  Artist <em>Required</em>
                  <input
                    required
                    maxLength={160}
                    value={communityArtist}
                    onChange={e => setCommunityArtist(e.target.value)}
                    placeholder="Artist or creator"
                  />
                </label>
                <label>
                  Genre <em>Required</em>
                  <select
                    required
                    value={communityGenre}
                    onChange={e => setCommunityGenre(e.target.value)}
                  >
                    <option value="">Choose a genre</option>
                    {GENRES.map(g => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Duration <em>Required · MM:SS</em>
                  <input
                    required
                    value={communityDuration}
                    onChange={e => setCommunityDuration(e.target.value)}
                    placeholder="e.g. 3:42"
                    pattern="\d{1,3}:[0-5]\d"
                    title="Minutes:seconds, for example 3:42"
                  />
                </label>
                <label className="community-upload-full">
                  Album <span className="community-optional">Optional</span>
                  <input
                    maxLength={160}
                    value={communityAlbum}
                    onChange={e => setCommunityAlbum(e.target.value)}
                    placeholder="Album name, if applicable"
                  />
                </label>
              </div>
            </div>

            <p className="community-upload-rights">
              By uploading, you confirm that you own this music or have permission to share it.
            </p>
            <div className="community-upload-actions">
              <button
                type="button"
                className="outline-button"
                onClick={() => setCommunityFormOpen(false)}
                disabled={busy}
              >
                Cancel
              </button>
              <button type="submit" className="primary-button" disabled={busy || !communityFile}>
                {busy ? "Publishing…" : "Upload to Lumen Music"}
              </button>
            </div>
          </form>
        </div>
      )}

      <audio
        ref={audio}
        onTimeUpdate={e => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={e => setDuration(e.currentTarget.duration)}
        onEnded={() =>
          repeat && audio.current
            ? ((audio.current.currentTime = 0), void audio.current.play())
            : next()
        }
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
    </main>
  );
}
