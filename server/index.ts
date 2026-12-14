import "dotenv/config";
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";
import express, { type NextFunction, type Request, type Response } from "express";
import session from "express-session";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

declare module "express-session" {
  interface SessionData {
    userId?: number;
  }
}

const directory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(directory, "..");
if (process.env.NODE_ENV === "production" && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error("Production requires a SESSION_SECRET with at least 32 characters.");
}
if ((process.env.ADMIN_EMAIL && !process.env.ADMIN_PASSWORD) || (!process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD)) {
  throw new Error("Set both ADMIN_EMAIL and ADMIN_PASSWORD to configure the Studio administrator.");
}
if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length < 12) {
  throw new Error("ADMIN_PASSWORD must be at least 12 characters.");
}
const databaseFile = process.env.DATABASE_FILE ?? path.join(projectRoot, ".data/lumen.sqlite");
fs.mkdirSync(path.dirname(databaseFile), { recursive: true });

const db = new Database(databaseFile);
db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('member', 'admin')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS titles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('movie', 'series')),
    year INTEGER NOT NULL,
    genre TEXT NOT NULL,
    rating TEXT NOT NULL DEFAULT 'TV-MA',
    duration TEXT NOT NULL,
    description TEXT NOT NULL,
    poster_url TEXT NOT NULL,
    backdrop_url TEXT NOT NULL,
    video_url TEXT NOT NULL DEFAULT '',
    featured INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL,
    avatar TEXT NOT NULL DEFAULT '✦'
  );
  CREATE TABLE IF NOT EXISTS sessions (
    sid TEXT PRIMARY KEY,
    sess TEXT NOT NULL,
    expires INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions(expires);
  CREATE TABLE IF NOT EXISTS watchlist (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title_id INTEGER NOT NULL REFERENCES titles(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, title_id)
  );
`);

type TitleInput = {
  name: string;
  kind: "movie" | "series";
  year: number;
  genre: string;
  rating: string;
  duration: string;
  description: string;
  posterUrl: string;
  backdropUrl: string;
  videoUrl: string;
  featured: boolean;
};

const starterTitles: (TitleInput & { slug: string })[] = [
  {
    slug: "the-last-light",
    name: "The Last Light",
    kind: "movie",
    year: 2025,
    genre: "Sci-Fi",
    rating: "PG-13",
    duration: "2h 08m",
    description: "When the stars begin to disappear, one lighthouse keeper discovers a signal that could bring the sky back to life.",
    posterUrl: "/art/the-last-light.svg",
    backdropUrl: "/art/the-last-light.svg",
    videoUrl: "",
    featured: true,
  },
  {
    slug: "blue-hour",
    name: "Blue Hour",
    kind: "series",
    year: 2025,
    genre: "Drama",
    rating: "TV-MA",
    duration: "2 Seasons",
    description: "An oceanographer returns to her island home and uncovers the stories her family buried beneath the tide.",
    posterUrl: "/art/blue-hour.svg",
    backdropUrl: "/art/blue-hour.svg",
    videoUrl: "",
    featured: false,
  },
  {
    slug: "after-the-quiet",
    name: "After the Quiet",
    kind: "movie",
    year: 2024,
    genre: "Thriller",
    rating: "R",
    duration: "1h 52m",
    description: "A radio host receives a call from a town that has been silent for twenty years.",
    posterUrl: "/art/after-the-quiet.svg",
    backdropUrl: "/art/after-the-quiet.svg",
    videoUrl: "",
    featured: false,
  },
  {
    slug: "wild-meridian",
    name: "Wild Meridian",
    kind: "series",
    year: 2024,
    genre: "Adventure",
    rating: "TV-14",
    duration: "1 Season",
    description: "Two estranged siblings cross an untamed continent to return a lost collection of letters.",
    posterUrl: "/art/wild-meridian.svg",
    backdropUrl: "/art/wild-meridian.svg",
    videoUrl: "",
    featured: false,
  },
  {
    slug: "small-worlds",
    name: "Small Worlds",
    kind: "movie",
    year: 2023,
    genre: "Documentary",
    rating: "PG",
    duration: "1h 36m",
    description: "A stunning journey into the overlooked universes that thrive just beyond our front doors.",
    posterUrl: "/art/small-worlds.svg",
    backdropUrl: "/art/small-worlds.svg",
    videoUrl: "",
    featured: false,
  },
  {
    slug: "the-golden-ones",
    name: "The Golden Ones",
    kind: "series",
    year: 2025,
    genre: "Comedy",
    rating: "TV-14",
    duration: "1 Season",
    description: "A struggling neighborhood theater gets one last chance, thanks to its very unlikely new owners.",
    posterUrl: "/art/the-golden-ones.svg",
    backdropUrl: "/art/the-golden-ones.svg",
    videoUrl: "",
    featured: false,
  },
];

const insertStarterTitle = db.prepare(`
  INSERT OR IGNORE INTO titles
    (slug, name, kind, year, genre, rating, duration, description, poster_url, backdrop_url, video_url, featured)
  VALUES
    (@slug, @name, @kind, @year, @genre, @rating, @duration, @description, @posterUrl, @backdropUrl, @videoUrl, @featured)
`);
starterTitles.forEach((title) => insertStarterTitle.run({ ...title, featured: Number(title.featured) }));

const adminEmail = process.env.ADMIN_EMAIL;
const adminPassword = process.env.ADMIN_PASSWORD;
if (adminEmail && adminPassword) {
  const existingAdmin = db.prepare("SELECT id FROM users WHERE email = ?").get(adminEmail) as { id: number } | undefined;
  if (!existingAdmin) {
    const result = db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'admin')")
      .run("Lumen Admin", adminEmail, bcrypt.hashSync(adminPassword, 12));
    db.prepare("INSERT INTO profiles (user_id, display_name) VALUES (?, ?)").run(result.lastInsertRowid, "Lumen Admin");
  }
}

class SqliteSessionStore extends session.Store {
  get(sid: string, callback: (error: unknown, sessionData?: session.SessionData | null) => void) {
    try {
      const row = db.prepare("SELECT sess, expires FROM sessions WHERE sid = ?").get(sid) as
        { sess: string; expires: number } | undefined;
      if (!row) return callback(null, null);
      if (row.expires <= Date.now()) {
        db.prepare("DELETE FROM sessions WHERE sid = ?").run(sid);
        return callback(null, null);
      }
      callback(null, JSON.parse(row.sess) as session.SessionData);
    } catch (error) {
      callback(error);
    }
  }

  set(sid: string, sessionData: session.SessionData, callback?: (error?: unknown) => void) {
    try {
      const expiresAt = sessionData.cookie.expires
        ? new Date(sessionData.cookie.expires).getTime()
        : Date.now() + 1000 * 60 * 60 * 24;
      db.prepare("INSERT OR REPLACE INTO sessions (sid, sess, expires) VALUES (?, ?, ?)")
        .run(sid, JSON.stringify(sessionData), expiresAt);
      db.prepare("DELETE FROM sessions WHERE expires <= ?").run(Date.now());
      callback?.();
    } catch (error) {
      callback?.(error);
    }
  }

  destroy(sid: string, callback?: (error?: unknown) => void) {
    try {
      db.prepare("DELETE FROM sessions WHERE sid = ?").run(sid);
      callback?.();
    } catch (error) {
      callback?.(error);
    }
  }

  touch(sid: string, sessionData: session.SessionData, callback?: (error?: unknown) => void) {
    this.set(sid, sessionData, callback);
  }
}

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(session({
  store: new SqliteSessionStore(),
  secret: process.env.SESSION_SECRET ?? "development-only-change-me",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 1000 * 60 * 60 * 24 * 14,
  },
}));

type User = { id: number; name: string; email: string; role: "member" | "admin"; displayName: string; avatar: string };
type AuthRequest = Request & { user?: User };
const findUser = db.prepare(`
  SELECT users.id, users.name, users.email, users.role,
    profiles.display_name AS displayName, profiles.avatar
  FROM users JOIN profiles ON profiles.user_id = users.id WHERE users.id = ?
`);
const currentUser = (request: Request): User | undefined =>
  request.session.userId
    ? findUser.get(request.session.userId) as User | undefined
    : undefined;

function requireUser(request: AuthRequest, response: Response, next: NextFunction) {
  const user = currentUser(request);
  if (!user) return response.status(401).json({ error: "Please sign in to continue." });
  request.user = user;
  next();
}

function requireAdmin(request: AuthRequest, response: Response, next: NextFunction) {
  requireUser(request, response, () => {
    if (request.user?.role !== "admin") return response.status(403).json({ error: "Admin access required." });
    next();
  });
}

const publicTitleSelect = `
  SELECT titles.id, titles.slug, titles.name, titles.kind, titles.year, titles.genre, titles.rating, titles.duration, titles.description,
    titles.poster_url AS posterUrl, titles.backdrop_url AS backdropUrl, titles.video_url AS videoUrl,
    titles.featured, titles.created_at AS createdAt
  FROM titles
`;
const serializeAdminTitle = (title: unknown) => {
  const record = title as Record<string, unknown> & { featured: number };
  return { ...record, featured: Boolean(record.featured) };
};
const slugify = (value: string) =>
  value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

app.get("/api/health", (_request, response) => response.json({ status: "ok" }));
app.get("/api/me", (request, response) => response.json({ user: currentUser(request) ?? null }));

app.post("/api/auth/register", (request, response) => {
  const name = typeof request.body.name === "string" ? request.body.name.trim() : "";
  const email = typeof request.body.email === "string" ? request.body.email.trim().toLowerCase() : "";
  const password = typeof request.body.password === "string" ? request.body.password : "";
  if (name.length < 2 || name.length > 50) return response.status(400).json({ error: "Name must be between 2 and 50 characters." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return response.status(400).json({ error: "Enter a valid email address." });
  if (password.length < 8 || password.length > 72) return response.status(400).json({ error: "Password must be between 8 and 72 characters." });
  try {
    const createAccount = db.transaction(() => {
      const result = db.prepare("INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)")
        .run(name, email, bcrypt.hashSync(password, 12));
      db.prepare("INSERT INTO profiles (user_id, display_name) VALUES (?, ?)").run(result.lastInsertRowid, name);
      return Number(result.lastInsertRowid);
    });
    const userId = createAccount();
    request.session.regenerate((error) => {
      if (error) return response.status(500).json({ error: "Unable to start your session." });
      request.session.userId = userId;
      request.session.save((saveError) => {
        if (saveError) return response.status(500).json({ error: "Unable to save your session." });
        response.status(201).json({ user: currentUser(request) });
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      return response.status(409).json({ error: "An account with that email already exists." });
    }
    throw error;
  }
});

app.post("/api/auth/login", (request, response) => {
  const email = typeof request.body.email === "string" ? request.body.email.trim().toLowerCase() : "";
  const password = typeof request.body.password === "string" ? request.body.password : "";
  const record = db.prepare("SELECT id, password_hash AS passwordHash FROM users WHERE email = ?").get(email) as
    { id: number; passwordHash: string } | undefined;
  if (!record || !bcrypt.compareSync(password, record.passwordHash)) {
    return response.status(401).json({ error: "Email or password is incorrect." });
  }
  request.session.regenerate((error) => {
    if (error) return response.status(500).json({ error: "Unable to start your session." });
    request.session.userId = record.id;
    request.session.save((saveError) => {
      if (saveError) return response.status(500).json({ error: "Unable to save your session." });
      response.json({ user: currentUser(request) });
    });
  });
});

app.post("/api/auth/logout", (request, response) => {
  request.session.destroy((error) => {
    if (error) return response.status(500).json({ error: "Unable to sign out." });
    response.clearCookie("connect.sid");
    response.status(204).end();
  });
});

app.patch("/api/profile", requireUser, (request: AuthRequest, response) => {
  const displayName = typeof request.body.displayName === "string" ? request.body.displayName.trim() : "";
  if (displayName.length < 2 || displayName.length > 40) {
    return response.status(400).json({ error: "Profile name must be between 2 and 40 characters." });
  }
  db.prepare("UPDATE profiles SET display_name = ? WHERE user_id = ?").run(displayName, request.user!.id);
  response.json({ user: currentUser(request) });
});

app.get("/api/titles", (request, response) => {
  const query = typeof request.query.q === "string" ? request.query.q.trim() : "";
  const kind = request.query.kind === "movie" || request.query.kind === "series" ? request.query.kind : null;
  const where: string[] = [];
  const params: string[] = [];
  if (query) {
    where.push("(name LIKE ? OR genre LIKE ? OR description LIKE ?)");
    params.push(`%${query}%`, `%${query}%`, `%${query}%`);
  }
  if (kind) {
    where.push("kind = ?");
    params.push(kind);
  }
  const results = db.prepare(`${publicTitleSelect}${where.length ? ` WHERE ${where.join(" AND ")}` : ""} ORDER BY featured DESC, created_at DESC`)
    .all(...params) as (Record<string, unknown> & { id: number; featured: number })[];
  const user = currentUser(request);
  const savedIds = user
    ? new Set((db.prepare("SELECT title_id FROM watchlist WHERE user_id = ?").all(user.id) as { title_id: number }[]).map((row) => row.title_id))
    : new Set<number>();
  response.json({ titles: results.map((item) => {
    const title = item as { id: number; featured: number };
    return { ...item, featured: Boolean(title.featured), inWatchlist: savedIds.has(title.id) };
  }) });
});

app.get("/api/titles/:slug", (request, response) => {
  const title = db.prepare(`${publicTitleSelect} WHERE slug = ?`).get(request.params.slug);
  if (!title) return response.status(404).json({ error: "Title not found." });
  const titleRecord = title as Record<string, unknown> & { featured: number };
  response.json({ title: { ...titleRecord, featured: Boolean(titleRecord.featured) } });
});

app.get("/api/watchlist", requireUser, (request: AuthRequest, response) => {
  const titles = db.prepare(`${publicTitleSelect}
    JOIN watchlist ON watchlist.title_id = titles.id
    WHERE watchlist.user_id = ? ORDER BY watchlist.created_at DESC`).all(request.user!.id) as
      (Record<string, unknown> & { featured: number })[];
  response.json({ titles: titles.map((title) => ({ ...title, featured: Boolean(title.featured), inWatchlist: true })) });
});

app.post("/api/watchlist/:id", requireUser, (request: AuthRequest, response) => {
  const titleId = Number(request.params.id);
  if (!Number.isInteger(titleId) || !db.prepare("SELECT id FROM titles WHERE id = ?").get(titleId)) {
    return response.status(404).json({ error: "Title not found." });
  }
  db.prepare("INSERT OR IGNORE INTO watchlist (user_id, title_id) VALUES (?, ?)").run(request.user!.id, titleId);
  response.status(204).end();
});

app.delete("/api/watchlist/:id", requireUser, (request: AuthRequest, response) => {
  db.prepare("DELETE FROM watchlist WHERE user_id = ? AND title_id = ?").run(request.user!.id, Number(request.params.id));
  response.status(204).end();
});

app.get("/api/admin/summary", requireAdmin, (_request, response) => {
  const counts = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM titles) AS titles,
      (SELECT COUNT(*) FROM users WHERE role = 'member') AS members,
      (SELECT COUNT(*) FROM titles WHERE kind = 'movie') AS movies,
      (SELECT COUNT(*) FROM titles WHERE kind = 'series') AS series
  `).get();
  response.json({ counts });
});

app.get("/api/admin/titles", requireAdmin, (_request, response) => {
  const titles = db.prepare(`${publicTitleSelect} ORDER BY created_at DESC`).all();
  response.json({ titles: titles.map(serializeAdminTitle) });
});

app.post("/api/admin/titles", requireAdmin, (request, response) => {
  const validation = validateTitle(request.body);
  if ("error" in validation) return response.status(400).json({ error: validation.error });
  const data = validation.title;
  const slug = uniqueSlug(data.name);
  const createTitle = db.transaction(() => {
    if (data.featured) db.prepare("UPDATE titles SET featured = 0").run();
    return db.prepare(`
      INSERT INTO titles
        (slug, name, kind, year, genre, rating, duration, description, poster_url, backdrop_url, video_url, featured)
      VALUES
        (@slug, @name, @kind, @year, @genre, @rating, @duration, @description, @posterUrl, @backdropUrl, @videoUrl, @featured)
    `).run({ ...data, slug, featured: Number(data.featured) });
  });
  const result = createTitle();
  const title = db.prepare(`${publicTitleSelect} WHERE id = ?`).get(result.lastInsertRowid);
  response.status(201).json({ title: serializeAdminTitle(title) });
});

app.put("/api/admin/titles/:id", requireAdmin, (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isInteger(id) || !db.prepare("SELECT id FROM titles WHERE id = ?").get(id)) {
    return response.status(404).json({ error: "Title not found." });
  }
  const validation = validateTitle(request.body);
  if ("error" in validation) return response.status(400).json({ error: validation.error });
  const data = validation.title;
  const updateTitle = db.transaction(() => {
    if (data.featured) db.prepare("UPDATE titles SET featured = 0 WHERE id != ?").run(id);
    db.prepare(`
      UPDATE titles SET name = @name, kind = @kind, year = @year, genre = @genre, rating = @rating,
        duration = @duration, description = @description, poster_url = @posterUrl,
        backdrop_url = @backdropUrl, video_url = @videoUrl, featured = @featured
      WHERE id = @id
    `).run({ ...data, id, featured: Number(data.featured) });
  });
  updateTitle();
  const title = db.prepare(`${publicTitleSelect} WHERE id = ?`).get(id);
  response.json({ title: serializeAdminTitle(title) });
});

app.delete("/api/admin/titles/:id", requireAdmin, (request, response) => {
  const result = db.prepare("DELETE FROM titles WHERE id = ?").run(Number(request.params.id));
  if (!result.changes) return response.status(404).json({ error: "Title not found." });
  response.status(204).end();
});

function validateTitle(input: unknown): { title: TitleInput } | { error: string } {
  if (!input || typeof input !== "object") return { error: "A title is required." };
  const body = input as Record<string, unknown>;
  const text = (key: string, maximum = 200) =>
    typeof body[key] === "string" && body[key].trim().length > 0 && body[key].trim().length <= maximum
      ? body[key].trim()
      : null;
  const name = text("name", 100);
  const genre = text("genre", 50);
  const rating = text("rating", 12);
  const duration = text("duration", 30);
  const description = text("description", 1200);
  const posterUrl = text("posterUrl", 500);
  const backdropUrl = text("backdropUrl", 500);
  const videoUrl = typeof body.videoUrl === "string" && body.videoUrl.length <= 1000 ? body.videoUrl.trim() : null;
  const kind = body.kind === "movie" || body.kind === "series" ? body.kind : null;
  const year = Number(body.year);
  if (!name || !genre || !rating || !duration || !description || !posterUrl || !backdropUrl || videoUrl === null || !kind) {
    return { error: "Complete every required field with a valid value." };
  }
  if (!Number.isInteger(year) || year < 1888 || year > new Date().getFullYear() + 2) {
    return { error: "Enter a valid release year." };
  }
  const isHttpUrl = (value: string) => {
    try {
      return ["http:", "https:"].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  };
  const isImageUrl = (value: string) =>
    (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) || isHttpUrl(value);
  if (!isImageUrl(posterUrl) || !isImageUrl(backdropUrl) || (videoUrl && !isHttpUrl(videoUrl))) {
    return { error: "Use HTTP or HTTPS URLs for media; poster and backdrop images may also use app-relative paths." };
  }
  if (typeof body.featured !== "boolean") return { error: "Choose whether this title is featured." };
  return { title: { name, kind, year, genre, rating, duration, description, posterUrl, backdropUrl, videoUrl, featured: body.featured } };
}

function uniqueSlug(name: string) {
  const base = slugify(name);
  let slug = base;
  let suffix = 2;
  while (db.prepare("SELECT id FROM titles WHERE slug = ?").get(slug)) {
    slug = `${base}-${suffix++}`;
  }
  return slug;
}

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  console.error(error);
  response.status(500).json({ error: "Something went wrong. Please try again." });
});

const port = Number(process.env.PORT ?? 3001);
if (process.env.NODE_ENV === "production") {
  const clientBuild = path.join(projectRoot, "dist");
  app.use(express.static(clientBuild));
  app.get("*", (_request, response) => response.sendFile(path.join(clientBuild, "index.html")));
}

app.listen(port, () => console.log(`Lumen API listening on http://localhost:${port}`));
