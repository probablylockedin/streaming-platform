import "dotenv/config";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import express, { type NextFunction, type Request, type Response } from "express";
import session from "express-session";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { openDatabase } from "./db";

declare module "express-session" {
  interface SessionData { userId?: number; csrf?: string }
}

const directory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(directory, "..");
const production = process.env.NODE_ENV === "production";
if (production && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error("Production requires SESSION_SECRET with at least 32 characters.");
}
if (production && !process.env.DATABASE_FILE) {
  throw new Error("Production requires DATABASE_FILE to point to persistent storage.");
}
const databaseFile = process.env.DATABASE_FILE ?? path.join(projectRoot, ".data/lumen.sqlite");
const db = openDatabase(databaseFile);

const starterTitles = [
  ["the-last-light","The Last Light","movie",2025,"Sci-Fi","PG-13","2h 08m","When the stars begin to disappear, one lighthouse keeper discovers a signal that could bring the sky back to life.","/art/the-last-light.svg","/art/the-last-light.svg","",1,"published"],
  ["blue-hour","Blue Hour","series",2025,"Drama","TV-MA","2 Seasons","An oceanographer returns to her island home and uncovers the stories her family buried beneath the tide.","/art/blue-hour.svg","/art/blue-hour.svg","",0,"published"],
  ["after-the-quiet","After the Quiet","movie",2024,"Thriller","R","1h 52m","A radio host receives a call from a town that has been silent for twenty years.","/art/after-the-quiet.svg","/art/after-the-quiet.svg","",0,"published"],
  ["wild-meridian","Wild Meridian","series",2024,"Adventure","TV-14","1 Season","Two estranged siblings cross an untamed continent to return a lost collection of letters.","/art/wild-meridian.svg","/art/wild-meridian.svg","",0,"published"],
  ["small-worlds","Small Worlds","movie",2023,"Documentary","PG","1h 36m","A stunning journey into the overlooked universes that thrive just beyond our front doors.","/art/small-worlds.svg","/art/small-worlds.svg","",0,"published"],
  ["the-golden-ones","The Golden Ones","series",2025,"Comedy","TV-14","1 Season","A struggling neighborhood theater gets one last chance, thanks to its very unlikely new owners.","/art/the-golden-ones.svg","/art/the-golden-ones.svg","",0,"published"],
] as const;
const seedTitles = db.prepare(`INSERT OR IGNORE INTO titles
  (slug,name,kind,year,genre,rating,duration,description,poster_url,backdrop_url,trailer_url,featured,status)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
starterTitles.forEach((title) => seedTitles.run(...title));

if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  if (process.env.ADMIN_PASSWORD.length < 12) throw new Error("ADMIN_PASSWORD must be at least 12 characters.");
  const existing = db.prepare("SELECT id FROM users WHERE email=?").get(process.env.ADMIN_EMAIL.toLowerCase());
  if (!existing) {
    const result = db.prepare("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?, 'admin')")
      .run("Lumen Admin", process.env.ADMIN_EMAIL.toLowerCase(), bcrypt.hashSync(process.env.ADMIN_PASSWORD,12));
    db.prepare("INSERT INTO profiles(user_id,display_name,avatar) VALUES(?,?,?)").run(result.lastInsertRowid,"Lumen Admin","spark");
  }
}

class SqliteSessionStore extends session.Store {
  get(sid: string, callback: (error: unknown, sessionData?: session.SessionData | null) => void) {
    try {
      const row = db.prepare("SELECT sess,expires FROM sessions WHERE sid=?").get(sid) as {sess:string;expires:number}|undefined;
      if (!row) return callback(null,null);
      if (row.expires <= Date.now()) { db.prepare("DELETE FROM sessions WHERE sid=?").run(sid); return callback(null,null); }
      callback(null,JSON.parse(row.sess));
    } catch (error) { callback(error); }
  }
  set(sid: string, data: session.SessionData, callback?: (error?: unknown)=>void) {
    try {
      const expires = data.cookie?.expires ? new Date(data.cookie.expires).getTime() : Date.now()+14*86400000;
      db.prepare("INSERT OR REPLACE INTO sessions(sid,sess,expires) VALUES(?,?,?)").run(sid,JSON.stringify(data),expires);
      db.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
      callback?.();
    } catch (error) { callback?.(error); }
  }
  destroy(sid: string, callback?: (error?:unknown)=>void) {
    try { db.prepare("DELETE FROM sessions WHERE sid=?").run(sid); callback?.(); } catch(error){ callback?.(error); }
  }
  touch(sid: string, data: session.SessionData, callback?: (error?:unknown)=>void) { this.set(sid,data,callback); }
}

type User = {id:number;name:string;email:string;role:"member"|"admin";displayName:string;avatar:string;disabled:number};
type AuthRequest = Request & {user?:User};

const app = express();
app.disable("x-powered-by");
app.use(express.json({limit:"1mb"}));
app.use(session({
  store:new SqliteSessionStore(),
  secret:process.env.SESSION_SECRET ?? "local-development-only-secret-change-me",
  resave:false,
  saveUninitialized:false,
  cookie:{httpOnly:true,sameSite:"lax",secure:production,maxAge:14*86400000},
}));

if (production) app.set("trust proxy",1);

const findUser = db.prepare(`SELECT u.id,u.name,u.email,u.role,p.display_name AS displayName,p.avatar,u.disabled
  FROM users u LEFT JOIN profiles p ON p.user_id=u.id WHERE u.id=?`);
const currentUser = (req:Request):User|undefined =>
  req.session.userId ? findUser.get(req.session.userId) as User|undefined : undefined;

function requireUser(req:AuthRequest,res:Response,next:NextFunction) {
  const user=currentUser(req);
  if(!user) return res.status(401).json({ok:false,error:"Please sign in to continue.",code:"UNAUTHENTICATED"});
  if(user.disabled) return res.status(403).json({ok:false,error:"This account has been disabled.",code:"ACCOUNT_DISABLED"});
  req.user=user; next();
}
function requireAdmin(req:AuthRequest,res:Response,next:NextFunction) {
  requireUser(req,res,()=> {
    if(req.user?.role!=="admin") return res.status(403).json({ok:false,error:"Admin access required.",code:"FORBIDDEN"});
    next();
  });
}

const mutatingMethods = new Set(["POST","PUT","PATCH","DELETE"]);
app.use((req,res,next)=>{
  if(mutatingMethods.has(req.method)) {
    const origin=req.headers.origin;
    if(origin && production) {
      const host=`${req.protocol}://${req.get("host")}`;
      if(origin!==host) return res.status(403).json({ok:false,error:"Cross-origin requests are not allowed.",code:"FORBIDDEN"});
    }
  }
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");
  res.setHeader("Cache-Control","no-store");
  next();
});

const buckets = new Map<string,{count:number;reset:number}>();
function rateLimit(max:number,windowMs:number) {
  return (req:Request,res:Response,next:NextFunction)=>{
    const key=`${req.ip}:${req.path}`;
    const now=Date.now(), bucket=buckets.get(key);
    if(!bucket || bucket.reset<=now) buckets.set(key,{count:1,reset:now+windowMs});
    else {
      bucket.count++;
      if(bucket.count>max) return res.status(429).json({ok:false,error:"Too many attempts. Please wait and try again.",code:"RATE_LIMITED"});
    }
    next();
  };
}

const text=(body:Record<string,unknown>,key:string,max=200,min=1)=>{
  const value=body[key];
  return typeof value==="string" && value.trim().length>=min && value.trim().length<=max ? value.trim() : null;
};
const validUrl=(value:string,allowRelative=true)=>{
  if(allowRelative && value.startsWith("/") && !value.startsWith("//") && !value.includes("\\\\")) return true;
  try { return ["http:","https:"].includes(new URL(value).protocol); } catch { return false; }
};
const titleSelect=`SELECT titles.id,titles.slug,titles.name,titles.kind,titles.year,titles.genre,titles.rating,titles.duration,
  titles.description,titles.poster_url AS posterUrl,titles.backdrop_url AS backdropUrl,titles.trailer_url AS trailerUrl,
  CASE WHEN titles.video_url!='' THEN 1 ELSE 0 END AS hasPlayback,
  titles.featured,titles.status,titles.created_at AS createdAt,titles.updated_at AS updatedAt
  FROM titles`;
const serializeTitle=(row:unknown)=>{
  const title=row as Record<string,unknown>&{featured:number;status:string};
  return {...title,featured:Boolean(title.featured)};
};

app.get("/api/health",(_req,res)=>{
  const dbOk=db.prepare("PRAGMA quick_check").get() as {quick_check:string};
  res.json({ok:true,status:"healthy",database:dbOk.quick_check==="ok",databasePathConfigured:Boolean(process.env.DATABASE_FILE)});
});
app.get("/api/me",(req,res)=>res.json({ok:true,user:currentUser(req)??null}));

app.post("/api/auth/register",rateLimit(5,15*60*1000),(req,res)=>{
  const name=text(req.body,"name",50,2),email=text(req.body,"email",254,3)?.toLowerCase();
  const password=typeof req.body.password==="string"?req.body.password:"";
  if(!name) return res.status(400).json({ok:false,error:"Name must be between 2 and 50 characters.",code:"VALIDATION"});
  if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ok:false,error:"Enter a valid email address.",code:"VALIDATION"});
  if(password.length<8||password.length>72||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password))
    return res.status(400).json({ok:false,error:"Password must be 8–72 characters and include a letter and number.",code:"VALIDATION"});
  try {
    const create=db.transaction(()=>{
      const result=db.prepare("INSERT INTO users(name,email,password_hash) VALUES(?,?,?)").run(name,email,bcrypt.hashSync(password,12));
      db.prepare("INSERT INTO profiles(user_id,display_name,avatar) VALUES(?,?,?)").run(result.lastInsertRowid,name,"spark");
      return Number(result.lastInsertRowid);
    });
    const userId=create();
    req.session.regenerate(error=>{
      if(error) return res.status(500).json({ok:false,error:"Unable to start your session.",code:"SESSION"});
      req.session.userId=userId;
      req.session.save(error2=>{
        if(error2) return res.status(500).json({ok:false,error:"Unable to save your session.",code:"SESSION"});
        res.status(201).json({ok:true,user:currentUser(req)});
      });
    });
  } catch(error) {
    if(error instanceof Error&&error.message.includes("UNIQUE")) return res.status(409).json({ok:false,error:"An account with that email already exists.",code:"CONFLICT"});
    throw error;
  }
});

app.post("/api/auth/login",rateLimit(8,10*60*1000),(req,res)=>{
  const email=text(req.body,"email",254,3)?.toLowerCase(),password=typeof req.body.password==="string"?req.body.password:"";
  const row=db.prepare("SELECT id,password_hash AS passwordHash,disabled FROM users WHERE email=?").get(email) as {id:number;passwordHash:string;disabled:number}|undefined;
  if(!row||row.disabled||!bcrypt.compareSync(password,row.passwordHash))
    return res.status(401).json({ok:false,error:"Email or password is incorrect.",code:"INVALID_CREDENTIALS"});
  req.session.regenerate(error=>{
    if(error) return res.status(500).json({ok:false,error:"Unable to start your session.",code:"SESSION"});
    req.session.userId=row.id;
    req.session.save(error2=>{
      if(error2) return res.status(500).json({ok:false,error:"Unable to save your session.",code:"SESSION"});
      res.json({ok:true,user:currentUser(req)});
    });
  });
});
app.post("/api/auth/logout",(req,res)=>{
  req.session.destroy(error=>{
    if(error) return res.status(500).json({ok:false,error:"Unable to sign out.",code:"SESSION"});
    res.clearCookie("connect.sid"); res.status(204).end();
  });
});

app.post("/api/auth/password-reset/request",rateLimit(5,15*60*1000),(_req,res)=>{
  res.json({ok:true,message:"Password reset delivery is not configured. No reset email has been sent."});
});
app.post("/api/auth/password-reset/confirm",(req,res)=>{
  const token=typeof req.body.token==="string"?req.body.token:"",password=typeof req.body.password==="string"?req.body.password:"";
  if(password.length<8||password.length>72||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password))
    return res.status(400).json({ok:false,error:"Password must be 8–72 characters and include a letter and number.",code:"VALIDATION"});
  const hash=crypto.createHash("sha256").update(token).digest("hex");
  const row=db.prepare("SELECT id,user_id,expires_at FROM reset_tokens WHERE token_hash=? AND used=0").get(hash) as {id:number;user_id:number;expires_at:number}|undefined;
  if(!row||row.expires_at<Date.now()) return res.status(400).json({ok:false,error:"Reset link is invalid or expired.",code:"INVALID_TOKEN"});
  db.transaction(()=>{db.prepare("UPDATE users SET password_hash=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(bcrypt.hashSync(password,12),row.user_id);db.prepare("UPDATE reset_tokens SET used=1 WHERE id=?").run(row.id);})();
  res.json({ok:true,message:"Password updated. You can now sign in."});
});

app.patch("/api/account/profile",requireUser,(req:AuthRequest,res)=>{
  const displayName=text(req.body,"displayName",40,2),avatar=text(req.body,"avatar",30,1);
  if(!displayName) return res.status(400).json({ok:false,error:"Display name must be between 2 and 40 characters.",code:"VALIDATION"});
  db.transaction(()=>{db.prepare("UPDATE profiles SET display_name=?,avatar=? WHERE user_id=?").run(displayName,avatar??"spark",req.user!.id);db.prepare("UPDATE users SET name=?,avatar=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(displayName,avatar??"spark",req.user!.id);})();
  res.json({ok:true,user:currentUser(req)});
});
app.patch("/api/account/password",requireUser,(req:AuthRequest,res)=>{
  const current=typeof req.body.currentPassword==="string"?req.body.currentPassword:"",next=typeof req.body.newPassword==="string"?req.body.newPassword:"";
  const row=db.prepare("SELECT password_hash AS passwordHash FROM users WHERE id=?").get(req.user!.id) as {passwordHash:string};
  if(!bcrypt.compareSync(current,row.passwordHash)) return res.status(400).json({ok:false,error:"Current password is incorrect.",code:"INVALID_PASSWORD"});
  if(next.length<8||next.length>72||!/[A-Za-z]/.test(next)||!/[0-9]/.test(next))
    return res.status(400).json({ok:false,error:"New password must be 8–72 characters and include a letter and number.",code:"VALIDATION"});
  db.prepare("UPDATE users SET password_hash=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(bcrypt.hashSync(next,12),req.user!.id);
  res.json({ok:true,message:"Password updated."});
});
app.patch("/api/account/email",requireUser,(req:AuthRequest,res)=>{
  const email=text(req.body,"email",254,3)?.toLowerCase();
  if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ok:false,error:"Enter a valid email address.",code:"VALIDATION"});
  try {db.prepare("UPDATE users SET email=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(email,req.user!.id);res.json({ok:true,user:currentUser(req)});}
  catch(error){if(error instanceof Error&&error.message.includes("UNIQUE")) return res.status(409).json({ok:false,error:"That email is already in use.",code:"CONFLICT"});throw error;}
});
app.delete("/api/account",requireUser,(req:AuthRequest,res)=>{
  db.prepare("DELETE FROM users WHERE id=?").run(req.user!.id);
  req.session.destroy(()=>{res.clearCookie("connect.sid");res.status(204).end();});
});

app.get("/api/titles",(req,res)=>{
  const q=typeof req.query.q==="string"?req.query.q.trim():"",kind=req.query.kind==="movie"||req.query.kind==="series"?req.query.kind:null;
  const genre=typeof req.query.genre==="string"?req.query.genre.trim():null;
  const sort=req.query.sort==="oldest"?"titles.year ASC,titles.created_at ASC":req.query.sort==="alphabetical"?"titles.name COLLATE NOCASE ASC":req.query.sort==="year"?"titles.year DESC,titles.name ASC":"titles.created_at DESC";
  const page=Math.max(1,Number(req.query.page)||1),limit=Math.min(100,Math.max(1,Number(req.query.limit)||24)),offset=(page-1)*limit;
  const clauses=["titles.status='published'"],params:unknown[]=[];
  if(q){clauses.push("(titles.name LIKE ? OR titles.genre LIKE ? OR titles.description LIKE ?)");const qLike=`%${q}%`;params.push(qLike,qLike,qLike);}
  if(kind){clauses.push("titles.kind=?");params.push(kind);}
  if(genre){clauses.push("titles.genre=?");params.push(genre);}
  const count=db.prepare(`SELECT COUNT(*) AS count FROM titles WHERE ${clauses.join(" AND ")}`).get(...params) as {count:number};
  const rows=db.prepare(`${titleSelect} WHERE ${clauses.join(" AND ")} ORDER BY ${sort} LIMIT ? OFFSET ?`).all(...params,limit,offset) as Record<string,unknown>[];
  const user=currentUser(req);
  const saved=user?new Set((db.prepare("SELECT title_id FROM watchlist WHERE user_id=?").all(user.id) as {title_id:number}[]).map(r=>r.title_id)):new Set();
  res.json({ok:true,titles:rows.map(row=>({...serializeTitle(row),inWatchlist:saved.has(row.id as number)})),page,total:count.count,pages:Math.max(1,Math.ceil(count.count/limit))});
});
app.get("/api/titles/:slug",(req,res)=>{
  const row=db.prepare(`${titleSelect} WHERE titles.slug=? AND titles.status='published'`).get(req.params.slug) as Record<string,unknown>|undefined;
  if(!row) return res.status(404).json({ok:false,error:"Title not found.",code:"NOT_FOUND"});
  const seasons=row.kind==="series"?db.prepare(`SELECT id,season_number AS seasonNumber,title,description,artwork_url AS artworkUrl,release_year AS releaseYear FROM seasons WHERE series_id=? ORDER BY season_number`).all(row.id):[];
  const user=currentUser(req),inWatchlist=user?Boolean(db.prepare("SELECT 1 FROM watchlist WHERE user_id=? AND title_id=?").get(user.id,row.id)):false;
  res.json({ok:true,title:{...serializeTitle(row),inWatchlist,seasons}});
});
app.get("/api/seasons/:id/episodes",(req,res)=>{
  const seasonId=Number(req.params.id);
  const season=db.prepare(`SELECT s.id,s.season_number AS seasonNumber,s.title,s.description,s.artwork_url AS artworkUrl,
    t.id AS seriesId,t.slug AS seriesSlug,t.name AS seriesName FROM seasons s JOIN titles t ON t.id=s.series_id WHERE s.id=? AND t.status='published'`).get(seasonId);
  if(!season) return res.status(404).json({ok:false,error:"Season not found.",code:"NOT_FOUND"});
  const episodes=db.prepare(`SELECT id,episode_number AS episodeNumber,title,description,runtime,thumbnail_url AS thumbnailUrl,
    CASE WHEN playback_url!='' THEN 1 ELSE 0 END AS hasPlayback,status,release_date AS releaseDate
    FROM episodes WHERE season_id=? AND status='published' ORDER BY episode_number`).all(seasonId);
  res.json({ok:true,season,episodes});
});
app.get("/api/playback/title/:slug",requireUser,(req,res)=>{
  const row=db.prepare("SELECT id,video_url AS playbackUrl,kind FROM titles WHERE slug=? AND status='published'").get(req.params.slug) as {id:number;playbackUrl:string;kind:string}|undefined;
  if(!row)return res.status(404).json({ok:false,error:"Title not found.",code:"NOT_FOUND"});
  if(!row.playbackUrl)return res.status(404).json({ok:false,error:"Playback is not configured for this title.",code:"NO_PLAYBACK"});
  res.json({ok:true,playbackUrl:row.playbackUrl});
});
app.get("/api/playback/episodes/:id",requireUser,(req,res)=>{
  const row=db.prepare(`SELECT e.playback_url AS playbackUrl FROM episodes e JOIN seasons s ON s.id=e.season_id
    JOIN titles t ON t.id=s.series_id WHERE e.id=? AND e.status='published' AND t.status='published'`)
    .get(Number(req.params.id)) as {playbackUrl:string}|undefined;
  if(!row)return res.status(404).json({ok:false,error:"Episode not found.",code:"NOT_FOUND"});
  if(!row.playbackUrl)return res.status(404).json({ok:false,error:"Playback is not configured for this episode.",code:"NO_PLAYBACK"});
  res.json({ok:true,playbackUrl:row.playbackUrl});
});

app.get("/api/watchlist",requireUser,(req:AuthRequest,res)=>{
  const rows=db.prepare(`${titleSelect} JOIN watchlist w ON w.title_id=titles.id WHERE w.user_id=? AND titles.status='published' ORDER BY w.created_at DESC`).all(req.user!.id) as Record<string,unknown>[];
  res.json({ok:true,titles:rows.map(row=>({...serializeTitle(row),inWatchlist:true}))});
});
app.post("/api/watchlist/:id",requireUser,(req:AuthRequest,res)=>{
  const id=Number(req.params.id),title=db.prepare("SELECT id FROM titles WHERE id=? AND status='published'").get(id);
  if(!title) return res.status(404).json({ok:false,error:"Title not found.",code:"NOT_FOUND"});
  db.prepare("INSERT OR IGNORE INTO watchlist(user_id,title_id) VALUES(?,?)").run(req.user!.id,id);
  res.status(204).end();
});
app.delete("/api/watchlist/:id",requireUser,(req:AuthRequest,res)=>{
  db.prepare("DELETE FROM watchlist WHERE user_id=? AND title_id=?").run(req.user!.id,Number(req.params.id));
  res.status(204).end();
});

app.put("/api/progress",requireUser,(req:AuthRequest,res)=>{
  const titleId=Number(req.body.titleId),episodeId=req.body.episodeId?Number(req.body.episodeId):null;
  const position=Math.max(0,Number(req.body.positionSeconds)||0),duration=Math.max(0,Number(req.body.durationSeconds)||0);
  if(!Number.isInteger(titleId)) return res.status(400).json({ok:false,error:"A valid title is required.",code:"VALIDATION"});
  const title=db.prepare("SELECT id,kind FROM titles WHERE id=? AND status='published'").get(titleId) as {id:number;kind:string}|undefined; if(!title)return res.status(404).json({ok:false,error:"Title not found.",code:"NOT_FOUND"});
  if(episodeId){const episode=db.prepare(`SELECT e.id FROM episodes e JOIN seasons s ON s.id=e.season_id
    WHERE e.id=? AND s.series_id=? AND e.status='published'`).get(episodeId,titleId);if(!episode||title.kind!=="series")return res.status(404).json({ok:false,error:"Episode not found for this series.",code:"NOT_FOUND"});
  }
  const completed=duration>0&&position/duration>=0.92?1:0;
  db.transaction(()=>{
    const existing=db.prepare(`SELECT rowid FROM playback_progress
      WHERE user_id=? AND title_id=? AND episode_id IS ?
      ORDER BY updated_at DESC,rowid DESC LIMIT 1`).get(req.user!.id,titleId,episodeId) as {rowid:number}|undefined;
    if(existing) {
      db.prepare(`UPDATE playback_progress SET position_seconds=?,duration_seconds=?,completed=?,updated_at=CURRENT_TIMESTAMP
        WHERE rowid=?`).run(position,duration,completed,existing.rowid);
    } else {
      db.prepare(`INSERT INTO playback_progress(user_id,title_id,episode_id,position_seconds,duration_seconds,completed,updated_at)
        VALUES(?,?,?,?,?,?,CURRENT_TIMESTAMP)`).run(req.user!.id,titleId,episodeId,position,duration,completed);
    }
  })();
  res.json({ok:true,progress:{titleId,episodeId,positionSeconds:position,durationSeconds:duration,completed:Boolean(completed)}});
});
app.get("/api/progress/continue",requireUser,(req:AuthRequest,res)=>{
  const rows=db.prepare(`SELECT pp.*,titles.name,titles.slug,titles.poster_url AS posterUrl,titles.backdrop_url AS backdropUrl,titles.kind,
    episodes.title AS episodeTitle,episodes.id AS episodeId FROM playback_progress pp
    JOIN titles ON titles.id=pp.title_id LEFT JOIN episodes ON episodes.id=pp.episode_id
    WHERE pp.user_id=? AND pp.completed=0
      AND pp.rowid=(SELECT latest.rowid FROM playback_progress latest
        WHERE latest.user_id=pp.user_id AND latest.title_id=pp.title_id AND latest.episode_id IS pp.episode_id
        ORDER BY latest.updated_at DESC,latest.rowid DESC LIMIT 1)
    ORDER BY pp.updated_at DESC LIMIT 20`).all(req.user!.id) as Record<string,unknown>[];
  res.json({ok:true,titles:rows});
});
app.get("/api/history",requireUser,(req:AuthRequest,res)=>{
  const rows=db.prepare(`SELECT pp.*,titles.name,titles.slug,titles.kind,episodes.title AS episodeTitle FROM playback_progress pp
    JOIN titles ON titles.id=pp.title_id LEFT JOIN episodes ON episodes.id=pp.episode_id
    WHERE pp.user_id=? ORDER BY pp.updated_at DESC LIMIT 100`).all(req.user!.id);
  res.json({ok:true,history:rows});
});
app.delete("/api/progress/:titleId",requireUser,(req:AuthRequest,res)=>{
  db.prepare("DELETE FROM playback_progress WHERE user_id=? AND title_id=?").run(req.user!.id,Number(req.params.titleId));
  res.status(204).end();
});

app.get("/api/discovery",(_req,res)=>{
  const featured=db.prepare(`${titleSelect} WHERE titles.status='published' AND titles.featured=1 ORDER BY titles.updated_at DESC`).all();
  const recent=db.prepare(`${titleSelect} WHERE titles.status='published' ORDER BY titles.created_at DESC LIMIT 12`).all();
  const movies=db.prepare(`${titleSelect} WHERE titles.status='published' AND titles.kind='movie' ORDER BY titles.created_at DESC LIMIT 12`).all();
  const series=db.prepare(`${titleSelect} WHERE titles.status='published' AND titles.kind='series' ORDER BY titles.created_at DESC LIMIT 12`).all();
  const genres=db.prepare(`SELECT DISTINCT genre FROM titles WHERE status='published' ORDER BY genre`).all() as {genre:string}[];
  res.json({ok:true,featured:featured.map(serializeTitle),recent:recent.map(serializeTitle),movies:movies.map(serializeTitle),series:series.map(serializeTitle),genres:genres.map(r=>r.genre)});
});

app.get("/api/admin/summary",requireAdmin,(_req,res)=>{
  const counts=db.prepare(`SELECT
    (SELECT COUNT(*) FROM titles) titles,
    (SELECT COUNT(*) FROM titles WHERE kind='movie') movies,
    (SELECT COUNT(*) FROM titles WHERE kind='series') series,
    (SELECT COUNT(*) FROM seasons) seasons,
    (SELECT COUNT(*) FROM episodes) episodes,
    (SELECT COUNT(*) FROM users WHERE role='member') members,
    (SELECT COUNT(*) FROM titles WHERE status='published') published,
    (SELECT COUNT(*) FROM titles WHERE status='draft') drafts`).get();
  res.json({ok:true,counts});
});
app.get("/api/admin/titles",requireAdmin,(_req,res)=>{
  const rows=db.prepare(`SELECT titles.id,titles.slug,titles.name,titles.kind,titles.year,titles.genre,titles.rating,titles.duration,
    titles.description,titles.poster_url AS posterUrl,titles.backdrop_url AS backdropUrl,titles.trailer_url AS trailerUrl,
    titles.video_url AS videoUrl,titles.featured,titles.status,titles.created_at AS createdAt,titles.updated_at AS updatedAt
    FROM titles ORDER BY titles.updated_at DESC`).all() as Record<string,unknown>[];
  res.json({ok:true,titles:rows.map(serializeTitle)});
});
app.get("/api/admin/members",requireAdmin,(req,res)=>{
  const q=typeof req.query.q==="string"?req.query.q.trim():"";
  const rows=q?db.prepare(`SELECT u.id,u.name,u.email,u.role,u.disabled,u.created_at AS createdAt,p.display_name AS displayName,p.avatar
    FROM users u LEFT JOIN profiles p ON p.user_id=u.id WHERE u.name LIKE ? OR u.email LIKE ? ORDER BY u.created_at DESC`).all(`%${q}%`,`%${q}%`)
    :db.prepare(`SELECT u.id,u.name,u.email,u.role,u.disabled,u.created_at AS createdAt,p.display_name AS displayName,p.avatar
      FROM users u LEFT JOIN profiles p ON p.user_id=u.id ORDER BY u.created_at DESC`).all();
  res.json({ok:true,members:rows});
});
app.patch("/api/admin/members/:id",requireAdmin,(req:AuthRequest,res)=>{
  const id=Number(req.params.id),user=db.prepare("SELECT id,role FROM users WHERE id=?").get(id) as {id:number;role:string}|undefined;
  if(!user)return res.status(404).json({ok:false,error:"Member not found.",code:"NOT_FOUND"});
  if(req.user?.id===id)return res.status(400).json({ok:false,error:"You cannot disable your own administrator account.",code:"VALIDATION"});
  if(user.role==="admin"&&req.user?.id!==id)return res.status(400).json({ok:false,error:"Another administrator cannot be modified here.",code:"VALIDATION"});
  if(typeof req.body.disabled!=="boolean")return res.status(400).json({ok:false,error:"Disabled status is required.",code:"VALIDATION"});
  db.prepare("UPDATE users SET disabled=? WHERE id=?").run(req.body.disabled?1:0,id);
  res.json({ok:true,message:req.body.disabled?"Member disabled.":"Member re-enabled."});
});

function uniqueSlug(name:string,excludeId?:number){
  const base=name.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"title";
  let slug=base,i=2;
  while(db.prepare(excludeId?"SELECT id FROM titles WHERE slug=? AND id!=?":"SELECT id FROM titles WHERE slug=?").get(...(excludeId?[slug,excludeId]:[slug])))slug=`${base}-${i++}`;
  return slug;
}
function validateTitle(body:Record<string,unknown>) {
  const name=text(body,"name",100,1),genre=text(body,"genre",50,1),rating=text(body,"rating",12,1),duration=text(body,"duration",30,0);
  const description=text(body,"description",1200,1),posterUrl=text(body,"posterUrl",500,1),backdropUrl=text(body,"backdropUrl",500,1);
  const trailerUrl=typeof body.trailerUrl==="string"&&body.trailerUrl.length<=1000?body.trailerUrl.trim():null;
  const videoUrl=typeof body.videoUrl==="string"&&body.videoUrl.length<=1000?body.videoUrl.trim():null;
  const kind=body.kind==="movie"||body.kind==="series"?body.kind:null,status=body.status==="draft"||body.status==="published"?body.status:null;
  const year=Number(body.year);
  if(!name||!genre||!rating||!duration||!description||!posterUrl||!backdropUrl||trailerUrl===null||videoUrl===null||!kind||!status)
    return {error:"Complete every required field with a valid value."};
  if(!Number.isInteger(year)||year<1888||year>new Date().getFullYear()+2)return {error:"Enter a valid release year."};
  if(!validUrl(posterUrl)||!validUrl(backdropUrl)||(trailerUrl&&!validUrl(trailerUrl,false))||(videoUrl&&!validUrl(videoUrl,false)))
    return {error:"Enter valid HTTP(S) media URLs or app-relative artwork paths."};
  if(typeof body.featured!=="boolean")return {error:"Choose whether this title is featured."};
  return {title:{name,kind,year,genre,rating,duration,description,posterUrl,backdropUrl,trailerUrl,videoUrl,status,featured:body.featured as boolean}};
}

app.post("/api/admin/titles",requireAdmin,(req,res)=>{
  const validation=validateTitle(req.body);if("error"in validation)return res.status(400).json({ok:false,error:validation.error,code:"VALIDATION"});
  const data=validation.title;
  const create=db.transaction(()=>{
    if(data.featured)db.prepare("UPDATE titles SET featured=0").run();
    return db.prepare(`INSERT INTO titles(slug,name,kind,year,genre,rating,duration,description,poster_url,backdrop_url,trailer_url,video_url,featured,status)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(uniqueSlug(data.name),data.name,data.kind,data.year,data.genre,data.rating,data.duration,data.description,data.posterUrl,data.backdropUrl,data.trailerUrl,data.videoUrl,data.featured?1:0,data.status);
  });
  const result=create(),title=db.prepare(`${titleSelect} WHERE titles.id=?`).get(result.lastInsertRowid);
  res.status(201).json({ok:true,title:serializeTitle(title)});
});
app.put("/api/admin/titles/:id",requireAdmin,(req,res)=>{
  const id=Number(req.params.id),existing=db.prepare("SELECT id FROM titles WHERE id=?").get(id);
  if(!existing)return res.status(404).json({ok:false,error:"Title not found.",code:"NOT_FOUND"});
  const validation=validateTitle(req.body);if("error"in validation)return res.status(400).json({ok:false,error:validation.error,code:"VALIDATION"});
  const data=validation.title;
  db.transaction(()=>{
    if(data.featured)db.prepare("UPDATE titles SET featured=0 WHERE id!=?").run(id);
    db.prepare(`UPDATE titles SET name=?,slug=?,kind=?,year=?,genre=?,rating=?,duration=?,description=?,poster_url=?,backdrop_url=?,
      trailer_url=?,video_url=?,featured=?,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(data.name,uniqueSlug(data.name,id),data.kind,data.year,data.genre,data.rating,data.duration,data.description,data.posterUrl,data.backdropUrl,data.trailerUrl,data.videoUrl,data.featured?1:0,data.status,id);
  })();
  res.json({ok:true,title:serializeTitle(db.prepare(`${titleSelect} WHERE titles.id=?`).get(id))});
});
app.delete("/api/admin/titles/:id",requireAdmin,(req,res)=>{
  const result=db.prepare("DELETE FROM titles WHERE id=?").run(Number(req.params.id));
  if(!result.changes)return res.status(404).json({ok:false,error:"Title not found.",code:"NOT_FOUND"});
  res.status(204).end();
});

app.get("/api/admin/titles/:id/seasons",requireAdmin,(req,res)=>{
  const seasons=db.prepare(`SELECT id,season_number AS seasonNumber,title,description,artwork_url AS artworkUrl,release_year AS releaseYear
    FROM seasons WHERE series_id=? ORDER BY season_number`).all(Number(req.params.id));
  res.json({ok:true,seasons});
});
app.post("/api/admin/titles/:id/seasons",requireAdmin,(req,res)=>{
  const series=db.prepare("SELECT id,kind FROM titles WHERE id=?").get(Number(req.params.id)) as {id:number;kind:string}|undefined;
  if(!series||series.kind!=="series")return res.status(404).json({ok:false,error:"Series not found.",code:"NOT_FOUND"});
  const number=Number(req.body.seasonNumber),title=text(req.body,"title",100,0)??"",description=text(req.body,"description",1200,0)??"",artworkUrl=typeof req.body.artworkUrl==="string"?req.body.artworkUrl.trim(): "",releaseYear=req.body.releaseYear?Number(req.body.releaseYear):null;
  if(!Number.isInteger(number)||number<1)return res.status(400).json({ok:false,error:"Season number must be positive.",code:"VALIDATION"});
  if(artworkUrl&&!validUrl(artworkUrl))return res.status(400).json({ok:false,error:"Enter a valid artwork URL.",code:"VALIDATION"});
  try{const result=db.prepare("INSERT INTO seasons(series_id,season_number,title,description,artwork_url,release_year) VALUES(?,?,?,?,?,?)").run(series.id,number,title,description,artworkUrl,releaseYear);res.status(201).json({ok:true,season:{id:Number(result.lastInsertRowid),seasonNumber:number,title,description,artworkUrl,releaseYear}});}
  catch(error){if(error instanceof Error&&error.message.includes("UNIQUE"))return res.status(409).json({ok:false,error:"That season number already exists.",code:"CONFLICT"});throw error;}
});
app.put("/api/admin/seasons/:id",requireAdmin,(req,res)=>{
  const id=Number(req.params.id),number=Number(req.body.seasonNumber),title=text(req.body,"title",100,0)??"",description=text(req.body,"description",1200,0)??"",artworkUrl=typeof req.body.artworkUrl==="string"?req.body.artworkUrl.trim(): "",releaseYear=req.body.releaseYear?Number(req.body.releaseYear):null;
  if(!db.prepare("SELECT id FROM seasons WHERE id=?").get(id))return res.status(404).json({ok:false,error:"Season not found.",code:"NOT_FOUND"});
  if(!Number.isInteger(number)||number<1)return res.status(400).json({ok:false,error:"Season number must be positive.",code:"VALIDATION"});
  db.prepare("UPDATE seasons SET season_number=?,title=?,description=?,artwork_url=?,release_year=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(number,title,description,artworkUrl,releaseYear,id);
  res.json({ok:true});
});
app.delete("/api/admin/seasons/:id",requireAdmin,(req,res)=>{
  const result=db.prepare("DELETE FROM seasons WHERE id=?").run(Number(req.params.id));if(!result.changes)return res.status(404).json({ok:false,error:"Season not found.",code:"NOT_FOUND"});res.status(204).end();
});

app.get("/api/admin/seasons/:id/episodes",requireAdmin,(req,res)=>{
  res.json({ok:true,episodes:db.prepare(`SELECT id,episode_number AS episodeNumber,title,description,runtime,thumbnail_url AS thumbnailUrl,playback_url AS playbackUrl,status,release_date AS releaseDate
    FROM episodes WHERE season_id=? ORDER BY episode_number`).all(Number(req.params.id))});
});
app.post("/api/admin/seasons/:id/episodes",requireAdmin,(req,res)=>{
  const seasonId=Number(req.params.id);if(!db.prepare("SELECT id FROM seasons WHERE id=?").get(seasonId))return res.status(404).json({ok:false,error:"Season not found.",code:"NOT_FOUND"});
  const number=Number(req.body.episodeNumber),title=text(req.body,"title",100,1),description=text(req.body,"description",1200,0)??"",runtime=text(req.body,"runtime",30,0)??"",thumbnailUrl=typeof req.body.thumbnailUrl==="string"?req.body.thumbnailUrl.trim(): "",playbackUrl=typeof req.body.playbackUrl==="string"?req.body.playbackUrl.trim(): "",status=req.body.status==="draft"||req.body.status==="published"?req.body.status:"published",releaseDate=typeof req.body.releaseDate==="string"?req.body.releaseDate:null;
  if(!title||!Number.isInteger(number)||number<1)return res.status(400).json({ok:false,error:"Episode title and a positive episode number are required.",code:"VALIDATION"});
  if(thumbnailUrl&&!validUrl(thumbnailUrl)||(playbackUrl&&!validUrl(playbackUrl,false)))return res.status(400).json({ok:false,error:"Enter valid HTTP(S) media URLs or app-relative artwork.",code:"VALIDATION"});
  try{const result=db.prepare(`INSERT INTO episodes(season_id,episode_number,title,description,runtime,thumbnail_url,playback_url,status,release_date)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(seasonId,number,title,description,runtime,thumbnailUrl,playbackUrl,status,releaseDate);res.status(201).json({ok:true,episodeId:Number(result.lastInsertRowid)});}
  catch(error){if(error instanceof Error&&error.message.includes("UNIQUE"))return res.status(409).json({ok:false,error:"That episode number already exists.",code:"CONFLICT"});throw error;}
});
app.put("/api/admin/episodes/:id",requireAdmin,(req,res)=>{
  const id=Number(req.params.id);if(!db.prepare("SELECT id FROM episodes WHERE id=?").get(id))return res.status(404).json({ok:false,error:"Episode not found.",code:"NOT_FOUND"});
  const number=Number(req.body.episodeNumber),title=text(req.body,"title",100,1),description=text(req.body,"description",1200,0)??"",runtime=text(req.body,"runtime",30,0)??"",thumbnailUrl=typeof req.body.thumbnailUrl==="string"?req.body.thumbnailUrl.trim(): "",playbackUrl=typeof req.body.playbackUrl==="string"?req.body.playbackUrl.trim(): "",status=req.body.status==="draft"||req.body.status==="published"?req.body.status:"published",releaseDate=typeof req.body.releaseDate==="string"?req.body.releaseDate:null;
  if(!title||!Number.isInteger(number)||number<1)return res.status(400).json({ok:false,error:"Episode title and a positive episode number are required.",code:"VALIDATION"});
  db.prepare(`UPDATE episodes SET episode_number=?,title=?,description=?,runtime=?,thumbnail_url=?,playback_url=?,status=?,release_date=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
    .run(number,title,description,runtime,thumbnailUrl,playbackUrl,status,releaseDate,id);
  res.json({ok:true});
});
app.delete("/api/admin/episodes/:id",requireAdmin,(req,res)=>{
  const result=db.prepare("DELETE FROM episodes WHERE id=?").run(Number(req.params.id));if(!result.changes)return res.status(404).json({ok:false,error:"Episode not found.",code:"NOT_FOUND"});res.status(204).end();
});

app.use((error:unknown,_req:Request,res:Response,_next:NextFunction)=>{
  console.error(error);
  res.status(500).json({ok:false,error:"Something went wrong. Please try again.",code:"INTERNAL_ERROR"});
});

const port=Number(process.env.PORT??3001);
if(production){
  app.use(express.static(path.join(projectRoot,"dist")));
  app.get("*",(_req,res)=>res.sendFile(path.join(projectRoot,"dist","index.html")));
}
app.listen(port,()=>console.log(`Lumen API listening on http://localhost:${port}`));
