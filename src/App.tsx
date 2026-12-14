import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight, ArrowUpRight, BadgeCheck, Bookmark, Check, ChevronDown, ChevronLeft,
  ChevronRight, Clapperboard, Film, Info, LogOut, Menu, Play, Plus, Search, Settings, Shield, Sparkles,
  Trash2, Tv, UserRound, X,
} from "lucide-react";

type User = { id: number; name: string; email: string; role: "member" | "admin"; displayName: string; avatar: string };
type Title = {
  id: number; slug: string; name: string; kind: "movie" | "series"; year: number; genre: string; rating: string;
  duration: string; description: string; posterUrl: string; backdropUrl: string; videoUrl: string;
  featured: boolean; inWatchlist?: boolean;
};
type TitleForm = Omit<Title, "id" | "slug" | "inWatchlist">;
type View = "home" | "movies" | "series" | "watchlist" | "admin";

const emptyForm: TitleForm = {
  name: "", kind: "movie", year: new Date().getFullYear(), genre: "", rating: "PG-13", duration: "",
  description: "", posterUrl: "", backdropUrl: "", videoUrl: "", featured: false,
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
    credentials: "same-origin",
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? "Something went wrong.");
  }
  return response.status === 204 ? undefined as T : response.json();
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [titles, setTitles] = useState<Title[]>([]);
  const [view, setView] = useState<View>("home");
  const [search, setSearch] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [profileOpen, setProfileOpen] = useState(false);
  const [activeTitle, setActiveTitle] = useState<Title | null>(null);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);

  const loadTitles = async () => {
    const data = await api<{ titles: Title[] }>("/api/titles");
    setTitles(data.titles);
  };
  const loadUser = async () => {
    const data = await api<{ user: User | null }>("/api/me");
    setUser(data.user);
  };

  useEffect(() => {
    Promise.all([loadTitles(), loadUser()]).catch((error: Error) => setToast(error.message));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const featured = titles.find((title) => title.featured) ?? titles[0];
  const visibleTitles = useMemo(() => titles.filter((title) => {
    if (view === "movies" && title.kind !== "movie") return false;
    if (view === "series" && title.kind !== "series") return false;
    if (view === "watchlist" && !title.inWatchlist) return false;
    return true;
  }), [titles, view]);

  const handleAuth = async (mode: "login" | "register", fields: { name?: string; email: string; password: string }) => {
    setBusy(true);
    try {
      const data = await api<{ user: User }>(`/api/auth/${mode}`, { method: "POST", body: JSON.stringify(fields) });
      setUser(data.user);
      setAuthOpen(false);
      setToast(mode === "login" ? `Welcome back, ${data.user.displayName}.` : "Your Lumen profile is ready.");
      await loadTitles();
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  };

  const toggleWatchlist = async (title: Title) => {
    if (!user) {
      setAuthMode("login");
      setAuthOpen(true);
      return;
    }
    try {
      await api(`/api/watchlist/${title.id}`, { method: title.inWatchlist ? "DELETE" : "POST" });
      setTitles((current) => current.map((item) => item.id === title.id ? { ...item, inWatchlist: !item.inWatchlist } : item));
      setToast(title.inWatchlist ? "Removed from My List." : "Added to My List.");
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Unable to update My List.");
    }
  };

  const signOut = async () => {
    await api("/api/auth/logout", { method: "POST" });
    setUser(null);
    setProfileOpen(false);
    setToast("You’ve been signed out.");
  };

  const navigate = (next: View) => {
    if (next === "watchlist" && !user) {
      setAuthOpen(true);
      return;
    }
    if (next === "admin" && user?.role !== "admin") return;
    setView(next);
    setMobileMenu(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const searchResults = search.trim()
    ? titles.filter((title) => `${title.name} ${title.genre} ${title.description}`.toLowerCase().includes(search.toLowerCase()))
    : [];

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => navigate("home")} aria-label="Lumen home">
          <span className="brand-mark"><span /></span><span className="brand-word">lumen</span>
        </button>
        <nav className={`main-nav ${mobileMenu ? "mobile-open" : ""}`}>
          <button className={view === "home" ? "nav-link selected" : "nav-link"} onClick={() => navigate("home")}>Home</button>
          <button className={view === "movies" ? "nav-link selected" : "nav-link"} onClick={() => navigate("movies")}>Movies</button>
          <button className={view === "series" ? "nav-link selected" : "nav-link"} onClick={() => navigate("series")}>Series</button>
          <button className={view === "watchlist" ? "nav-link selected" : "nav-link"} onClick={() => navigate("watchlist")}>My List</button>
          {user?.role === "admin" && <button className={view === "admin" ? "nav-link selected admin-link" : "nav-link admin-link"} onClick={() => navigate("admin")}><Shield size={14} /> Studio</button>}
        </nav>
        <div className="top-actions">
          <label className="search-box">
            <Search size={17} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Titles, genres..." aria-label="Search titles" />
            {search && <button className="icon-button clear-search" onClick={() => setSearch("")} aria-label="Clear search"><X size={14} /></button>}
          </label>
          {user ? (
            <button className="profile-button" onClick={() => setProfileOpen(true)} aria-label="Open profile">
              <span className="avatar">{user.avatar || user.displayName.charAt(0).toUpperCase()}</span>
              <ChevronDown size={14} />
            </button>
          ) : <button className="sign-in" onClick={() => { setAuthMode("login"); setAuthOpen(true); }}>Sign in</button>}
          <button className="mobile-toggle icon-button" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Toggle menu"><Menu size={20} /></button>
        </div>
      </header>

      {search.trim() ? (
        <main className="search-page">
          <div className="section-heading"><span className="eyebrow">DISCOVER</span><h1>Search results</h1><p>{searchResults.length} title{searchResults.length === 1 ? "" : "s"} for “{search}”</p></div>
          <PosterGrid titles={searchResults} onSelect={setActiveTitle} onToggle={toggleWatchlist} />
          {!searchResults.length && <EmptyState title="No stories found" detail="Try another title, genre, or keyword." />}
        </main>
      ) : view === "admin" && user?.role === "admin" ? (
        <AdminStudio onToast={setToast} onUpdated={loadTitles} />
      ) : view === "home" ? (
        <>
          {featured && <Hero title={featured} onPlay={setActiveTitle} onDetails={setActiveTitle} onAdd={() => toggleWatchlist(featured)} inList={Boolean(featured.inWatchlist)} />}
          <main className="home-content">
            <div className="welcome-strip">
              <div><Sparkles size={16} /><span>Curated for the curious</span></div>
              <span className="welcome-divider" />
              <span>Independent stories. Unforgettable worlds.</span>
            </div>
            <ContentRow title="Picked for your next night in" subtitle="A few stories we think you’ll love" titles={titles.filter((title) => !title.featured)} onSelect={setActiveTitle} onToggle={toggleWatchlist} />
            <ContentRow title="Movies" subtitle="Feature films for every mood" titles={titles.filter((title) => title.kind === "movie")} onSelect={setActiveTitle} onToggle={toggleWatchlist} action={() => navigate("movies")} />
            <ContentRow title="Series to get lost in" subtitle="Your next great long-watch starts here" titles={titles.filter((title) => title.kind === "series")} onSelect={setActiveTitle} onToggle={toggleWatchlist} action={() => navigate("series")} />
          </main>
          <Footer />
        </>
      ) : (
        <main className="catalog-page">
          <div className="catalog-heading">
            <div><span className="eyebrow">{view === "watchlist" ? "YOUR COLLECTION" : "THE LUMEN LIBRARY"}</span><h1>{view === "movies" ? "Movies" : view === "series" ? "Series" : "My List"}</h1>
              <p>{view === "watchlist" ? "Saved for whenever you’re ready." : "Find a story that stays with you."}</p></div>
            <div className="sort-control">Explore <ChevronDown size={15} /></div>
          </div>
          <PosterGrid titles={visibleTitles} onSelect={setActiveTitle} onToggle={toggleWatchlist} />
          {!visibleTitles.length && <EmptyState title={view === "watchlist" ? "Your list is waiting" : "Nothing here just yet"} detail={view === "watchlist" ? "Save a title and it’ll be right here when you need it." : "Check back soon for something new to watch."} />}
          <Footer />
        </main>
      )}

      {activeTitle && <TitleDialog title={activeTitle} user={user} onClose={() => setActiveTitle(null)} onToggle={() => toggleWatchlist(activeTitle)} />}
      {authOpen && <AuthDialog mode={authMode} busy={busy} onMode={setAuthMode} onClose={() => setAuthOpen(false)} onSubmit={handleAuth} />}
      {profileOpen && user && <ProfilePanel user={user} onClose={() => setProfileOpen(false)} onSignOut={signOut} onSave={async (displayName) => {
        try {
          const data = await api<{ user: User }>("/api/profile", { method: "PATCH", body: JSON.stringify({ displayName }) });
          setUser(data.user);
          setToast("Profile updated.");
        } catch (error) { setToast(error instanceof Error ? error.message : "Unable to update profile."); }
      }} />}
      {toast && <div className="toast"><span className="toast-check"><Check size={14} /></span>{toast}</div>}
    </div>
  );
}

function Hero({ title, onPlay, onDetails, onAdd, inList }: { title: Title; onPlay: (title: Title) => void; onDetails: (title: Title) => void; onAdd: () => void; inList: boolean }) {
  return (
    <section className="hero" style={{ backgroundImage: `linear-gradient(90deg, #090b10 1%, rgba(9,11,16,.91) 27%, rgba(9,11,16,.35) 61%, rgba(9,11,16,.08) 100%),linear-gradient(0deg,#090b10 0%,transparent 42%),url("${title.backdropUrl}")` }}>
      <div className="hero-content">
        <div className="hero-kicker"><span className="lumen-dot" /> LUMEN ORIGINAL <span className="kicker-line" /></div>
        <h1>{title.name}</h1>
        <p className="hero-description">{title.description}</p>
        <div className="title-meta"><span className="match"><BadgeCheck size={15} /> 98% for you</span><span>{title.year}</span><span className="rating-badge">{title.rating}</span><span>{title.duration}</span><span className="genre-pill">{title.genre}</span></div>
        <div className="hero-actions">
          <button className="primary-button" onClick={() => onPlay(title)}>{title.videoUrl ? <Play size={16} fill="currentColor" /> : <Info size={16} />} {title.videoUrl ? "Watch now" : "Explore title"} <ArrowRight size={16} /></button>
          <button className="glass-button" onClick={() => onDetails(title)}><Info size={17} /> More info</button>
          <button className="circle-button" onClick={onAdd} aria-label={inList ? "Remove from list" : "Add to list"}>{inList ? <Check size={19} /> : <Plus size={19} />}</button>
        </div>
      </div>
      <div className="hero-note"><span className="note-line" /><span>YOUR NEXT FAVORITE STORY</span></div>
      <div className="hero-count">01 <span>/ 04</span></div>
    </section>
  );
}

function ContentRow({ title, subtitle, titles, onSelect, onToggle, action }: { title: string; subtitle: string; titles: Title[]; onSelect: (title: Title) => void; onToggle: (title: Title) => void; action?: () => void }) {
  if (!titles.length) return null;
  return (
    <section className="content-row">
      <div className="row-header"><div><h2>{title}</h2><p>{subtitle}</p></div><div className="row-actions">{action && <button className="see-all" onClick={action}>See all <ArrowUpRight size={14} /></button>}<button className="row-arrow" aria-label="Scroll titles left"><ChevronLeft size={17} /></button><button className="row-arrow" aria-label="Scroll titles right"><ChevronRight size={17} /></button></div></div>
      <div className="poster-row">{titles.map((item, index) => <PosterCard key={item.id} title={item} index={index} onSelect={onSelect} onToggle={onToggle} />)}</div>
    </section>
  );
}

function PosterCard({ title, index, onSelect, onToggle }: { title: Title; index: number; onSelect: (title: Title) => void; onToggle: (title: Title) => void }) {
  return (
    <article className="poster-card" style={{ animationDelay: `${Math.min(index, 6) * 55}ms` }}>
      <button className="poster-art" onClick={() => onSelect(title)} style={{ backgroundImage: `linear-gradient(0deg,rgba(5,7,10,.88),transparent 58%),url("${title.posterUrl}")` }} aria-label={`View ${title.name}`}>
        <span className="poster-type">{title.kind === "movie" ? <Film size={11} /> : <Tv size={11} />}{title.kind}</span>
        <span className="poster-info"><span>{title.name}</span><small>{title.year} <i /> {title.genre}</small></span>
        <span className="poster-play"><Play size={17} fill="currentColor" /></span>
      </button>
      <button className={`poster-save ${title.inWatchlist ? "saved" : ""}`} onClick={() => onToggle(title)} aria-label={title.inWatchlist ? "Remove from list" : "Add to list"}>{title.inWatchlist ? <Check size={15} /> : <Plus size={15} />}</button>
    </article>
  );
}

function PosterGrid({ titles, onSelect, onToggle }: { titles: Title[]; onSelect: (title: Title) => void; onToggle: (title: Title) => void }) {
  return <div className="poster-grid">{titles.map((title, index) => <PosterCard key={title.id} title={title} index={index} onSelect={onSelect} onToggle={onToggle} />)}</div>;
}

function TitleDialog({ title, user, onClose, onToggle }: { title: Title; user: User | null; onClose: () => void; onToggle: () => void }) {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="title-modal">
        <button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
        {playing && title.videoUrl ? <video className="video-player" controls autoPlay src={title.videoUrl} /> : (
          <div className="modal-art" style={{ backgroundImage: `linear-gradient(0deg,#11141a 0%,rgba(17,20,26,.1) 68%),url("${title.backdropUrl}")` }}>
            <span className="modal-film-mark"><Clapperboard size={16} /> LUMEN FILM</span>
            {title.videoUrl && <button className="modal-play" onClick={() => setPlaying(true)}><Play size={18} fill="currentColor" /> Play title</button>}
          </div>
        )}
        <div className="modal-body">
          <span className="eyebrow">{title.kind === "movie" ? "FEATURE FILM" : "LUMEN SERIES"}</span>
          <h2>{title.name}</h2>
          <div className="title-meta"><span className="match"><BadgeCheck size={15} /> 98% for you</span><span>{title.year}</span><span className="rating-badge">{title.rating}</span><span>{title.duration}</span></div>
          <p>{title.description}</p>
          <div className="modal-detail-line"><span>Genre</span><strong>{title.genre}</strong></div>
          {!title.videoUrl && <p className="playback-note">Playback isn’t configured yet. Add a licensed video URL in Studio to enable streaming.</p>}
          <div className="modal-buttons">
            {title.videoUrl && <button className="primary-button" onClick={() => setPlaying(true)}><Play size={16} fill="currentColor" /> Play</button>}
            <button className="glass-button" onClick={onToggle}>{title.inWatchlist ? <Check size={17} /> : <Plus size={17} />}{title.inWatchlist ? "In My List" : "My List"}</button>
            {!user && <span className="modal-hint">Sign in to save titles</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

function AuthDialog({ mode, busy, onMode, onClose, onSubmit }: { mode: "login" | "register"; busy: boolean; onMode: (mode: "login" | "register") => void; onClose: () => void; onSubmit: (mode: "login" | "register", fields: { name?: string; email: string; password: string }) => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <div className="modal-backdrop auth-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="auth-modal">
        <button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
        <div className="auth-logo"><span className="brand-mark"><span /></span></div>
        <span className="eyebrow">{mode === "login" ? "WELCOME BACK" : "MAKE YOURSELF AT HOME"}</span>
        <h2>{mode === "login" ? "Stories missed you." : "A better kind of watchlist."}</h2>
        <p>{mode === "login" ? "Sign in and pick up right where you left off." : "Create your free profile to save the stories you love."}</p>
        <form onSubmit={(event) => { event.preventDefault(); onSubmit(mode, { name, email, password }); }}>
          {mode === "register" && <label>Your name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Alex Morgan" autoComplete="name" required minLength={2} maxLength={50} /></label>}
          <label>Email address<input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" type="email" autoComplete="email" required /></label>
          <label>Password<input value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={8} maxLength={72} /></label>
          <button className="primary-button auth-submit" disabled={busy}>{busy ? "One moment..." : mode === "login" ? "Sign in" : "Create account"} <ArrowRight size={16} /></button>
        </form>
        <div className="auth-switch">{mode === "login" ? "New to Lumen?" : "Already have an account?"} <button onClick={() => onMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "Create an account" : "Sign in"}</button></div>
        <div className="auth-terms">By continuing, you agree to our Terms of Service and Privacy Policy.</div>
      </div>
    </div>
  );
}

function ProfilePanel({ user, onClose, onSignOut, onSave }: { user: User; onClose: () => void; onSignOut: () => void; onSave: (name: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.displayName);
  return (
    <div className="modal-backdrop profile-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <aside className="profile-panel">
        <button className="modal-close" onClick={onClose} aria-label="Close"><X size={19} /></button>
        <span className="eyebrow">YOUR ACCOUNT</span>
        <div className="profile-large"><span className="avatar avatar-large">{user.avatar || user.displayName.charAt(0).toUpperCase()}</span><div><h2>{user.displayName}</h2><span>{user.role === "admin" ? "Studio administrator" : "Lumen member"}</span></div></div>
        <div className="profile-divider" />
        <div className="profile-email"><span>Email</span><strong>{user.email}</strong></div>
        {editing ? <form className="profile-edit" onSubmit={(event) => { event.preventDefault(); onSave(name); setEditing(false); }}><label>Display name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={40} minLength={2} /></label><button className="primary-button">Save changes</button></form> : <button className="panel-action" onClick={() => setEditing(true)}><UserRound size={17} /> Edit profile <ArrowRight size={15} /></button>}
        {user.role === "admin" && <div className="profile-admin-note"><Shield size={17} /><span>Admin access enabled<br /><small>Manage your library in Studio.</small></span></div>}
        <button className="signout-button" onClick={onSignOut}><LogOut size={17} /> Sign out</button>
        <div className="profile-bottom"><Settings size={14} /> Account settings <span>›</span></div>
      </aside>
    </div>
  );
}

function AdminStudio({ onToast, onUpdated }: { onToast: (message: string) => void; onUpdated: () => Promise<void> }) {
  const [adminTitles, setAdminTitles] = useState<Title[]>([]);
  const [counts, setCounts] = useState({ titles: 0, members: 0, movies: 0, series: 0 });
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Title | null>(null);
  const [form, setForm] = useState<TitleForm>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("");

  const loadAdmin = async () => {
    try {
      const [titlesData, summary] = await Promise.all([
        api<{ titles: Title[] }>("/api/admin/titles"),
        api<{ counts: typeof counts }>("/api/admin/summary"),
      ]);
      setAdminTitles(titlesData.titles);
      setCounts(summary.counts);
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Could not load studio.");
    } finally { setLoading(false); }
  };
  useEffect(() => { void loadAdmin(); }, []);
  const startCreate = () => { setEditing(null); setForm(emptyForm); setFormOpen(true); };
  const startEdit = (title: Title) => {
    setEditing(title);
    setForm({ name: title.name, kind: title.kind, year: title.year, genre: title.genre, rating: title.rating, duration: title.duration, description: title.description, posterUrl: title.posterUrl, backdropUrl: title.backdropUrl, videoUrl: title.videoUrl, featured: title.featured });
    setFormOpen(true);
  };
  const submitTitle = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api(`/api/admin/titles${editing ? `/${editing.id}` : ""}`, {
        method: editing ? "PUT" : "POST",
        body: JSON.stringify(form),
      });
      await Promise.all([loadAdmin(), onUpdated()]);
      setFormOpen(false);
      onToast(editing ? "Title updated." : "Title added to your library.");
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Unable to save title.");
    } finally { setBusy(false); }
  };
  const deleteTitle = async (title: Title) => {
    if (!window.confirm(`Remove “${title.name}” from your library?`)) return;
    try {
      await api(`/api/admin/titles/${title.id}`, { method: "DELETE" });
      await Promise.all([loadAdmin(), onUpdated()]);
      onToast("Title removed.");
    } catch (error) { onToast(error instanceof Error ? error.message : "Unable to remove title."); }
  };
  const filtered = adminTitles.filter((title) => `${title.name} ${title.genre} ${title.kind}`.toLowerCase().includes(filter.toLowerCase()));

  return (
    <main className="studio">
      <div className="studio-top"><div className="studio-breadcrumb"><span>Workspace</span><ChevronRight size={14} /><strong>Studio</strong></div><div className="studio-live"><span /> ALL SYSTEMS OPERATIONAL</div></div>
      <div className="studio-heading"><div><span className="eyebrow"><Shield size={13} /> LUMEN STUDIO</span><h1>Good stories start here.</h1><p>Your library, audience, and publishing tools — all in one place.</p></div><button className="primary-button" onClick={startCreate}><Plus size={17} /> Add a title</button></div>
      <div className="stat-grid">
        <StatCard label="Total titles" number={counts.titles} icon={<Clapperboard size={18} />} trend="In your library" />
        <StatCard label="Movies" number={counts.movies} icon={<Film size={18} />} trend="Feature films" />
        <StatCard label="Series" number={counts.series} icon={<Tv size={18} />} trend="Original series" />
        <StatCard label="Members" number={counts.members} icon={<UserRound size={18} />} trend="Growing community" />
      </div>
      <section className="library-panel">
        <div className="library-heading"><div><h2>Library</h2><p>Manage titles across your platform.</p></div><button className="outline-button" onClick={startCreate}><Plus size={15} /> New title</button></div>
        <div className="library-toolbar"><label className="table-search"><Search size={16} /><input placeholder="Find a title..." value={filter} onChange={(event) => setFilter(event.target.value)} /></label><span>{filtered.length} titles</span></div>
        <div className="table-wrap"><table><thead><tr><th>TITLE</th><th>TYPE</th><th>RELEASE</th><th>GENRE</th><th>STATUS</th><th /></tr></thead><tbody>
          {filtered.map((title) => <tr key={title.id}><td><div className="table-title"><img src={title.posterUrl} alt="" /><span><strong>{title.name}</strong><small>{title.duration}</small></span></div></td><td><span className="type-chip">{title.kind === "movie" ? "Movie" : "Series"}</span></td><td>{title.year}</td><td>{title.genre}</td><td><span className="published"><span /> Published</span></td><td><div className="row-menu"><button aria-label={`Edit ${title.name}`} onClick={() => startEdit(title)}><Settings size={15} /></button><button aria-label={`Delete ${title.name}`} onClick={() => deleteTitle(title)}><Trash2 size={15} /></button></div></td></tr>)}
          {!filtered.length && <tr><td colSpan={6} className="table-empty">{loading ? "Loading library..." : "No titles match your search."}</td></tr>}
        </tbody></table></div>
        <div className="library-foot"><span>Showing {filtered.length} of {adminTitles.length} titles</span><span><BadgeCheck size={14} /> All changes saved</span></div>
      </section>
      <div className="studio-tip"><span className="tip-icon"><Sparkles size={17} /></span><div><strong>Make your next release shine</strong><p>Add artwork in landscape and portrait formats to give every title its own look across Lumen.</p></div><ArrowUpRight size={16} /></div>
      {formOpen && <TitleFormDialog form={form} editing={Boolean(editing)} busy={busy} onChange={setForm} onClose={() => setFormOpen(false)} onSubmit={submitTitle} />}
    </main>
  );
}

function StatCard({ label, number, icon, trend }: { label: string; number: number; icon: React.ReactNode; trend: string }) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><span className="stat-icon">{icon}</span></div><strong>{number.toLocaleString()}</strong><small>{trend}</small></div>;
}

function TitleFormDialog({ form, editing, busy, onChange, onClose, onSubmit }: { form: TitleForm; editing: boolean; busy: boolean; onChange: (form: TitleForm) => void; onClose: () => void; onSubmit: (event: React.FormEvent) => void }) {
  const update = (key: keyof TitleForm, value: string | number | boolean) => onChange({ ...form, [key]: value });
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="title-form-modal">
        <div className="form-modal-head"><div><span className="eyebrow">CONTENT STUDIO</span><h2>{editing ? "Edit title" : "Add to your library"}</h2><p>Everything you need to bring a new story to Lumen.</p></div><button className="modal-close form-close" onClick={onClose}><X size={19} /></button></div>
        <form onSubmit={onSubmit}>
          <div className="form-grid">
            <label className="form-wide">Title name<input value={form.name} onChange={(event) => update("name", event.target.value)} placeholder="e.g. The Midnight Garden" required maxLength={100} /></label>
            <label>Content type<select value={form.kind} onChange={(event) => update("kind", event.target.value)}><option value="movie">Movie</option><option value="series">Series</option></select></label>
            <label>Release year<input type="number" value={form.year} onChange={(event) => update("year", Number(event.target.value))} min="1888" max={new Date().getFullYear() + 2} required /></label>
            <label>Genre<input value={form.genre} onChange={(event) => update("genre", event.target.value)} placeholder="Drama" required maxLength={50} /></label>
            <label>Rating<select value={form.rating} onChange={(event) => update("rating", event.target.value)}>{["G", "PG", "PG-13", "R", "TV-Y", "TV-PG", "TV-14", "TV-MA"].map((item) => <option key={item}>{item}</option>)}</select></label>
            <label>Runtime / seasons<input value={form.duration} onChange={(event) => update("duration", event.target.value)} placeholder="1h 48m or 2 Seasons" required maxLength={30} /></label>
            <label className="form-wide">Short description<textarea value={form.description} onChange={(event) => update("description", event.target.value)} placeholder="A few words to draw them in..." required maxLength={1200} rows={3} /></label>
            <label className="form-wide">Poster image URL<input value={form.posterUrl} onChange={(event) => update("posterUrl", event.target.value)} placeholder="https://... or /art/poster.svg" required maxLength={500} /></label>
            <label className="form-wide">Wide backdrop image URL<input value={form.backdropUrl} onChange={(event) => update("backdropUrl", event.target.value)} placeholder="https://... or /art/backdrop.svg" required maxLength={500} /></label>
            <label className="form-wide">Video URL <span className="optional">(optional — licensed content only)</span><input type="url" value={form.videoUrl} onChange={(event) => update("videoUrl", event.target.value)} placeholder="https://your-cdn.com/video.mp4" /></label>
            <label className="featured-check form-wide"><input type="checkbox" checked={form.featured} onChange={(event) => update("featured", event.target.checked)} /><span><strong>Feature on the homepage</strong><small>Give this title the hero spotlight.</small></span></label>
          </div>
          <div className="form-footer"><span><Shield size={14} /> Only add content you own or are licensed to distribute.</span><button className="primary-button" disabled={busy}>{busy ? "Saving..." : editing ? "Save changes" : "Publish title"} <ArrowRight size={16} /></button></div>
        </form>
      </div>
    </div>
  );
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="empty-state"><span className="empty-mark"><Bookmark size={21} /></span><h2>{title}</h2><p>{detail}</p></div>;
}

function Footer() {
  return <footer className="footer"><div className="footer-brand"><span className="brand-mark"><span /></span><span>lumen</span></div><span>Stories worth staying up for.</span><div>© 2025 Lumen <span className="footer-separator">·</span> A home for stories, made with care.</div></footer>;
}
