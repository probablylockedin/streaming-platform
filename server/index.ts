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
if (production && !process.env.DATABASE_URL) {
  throw new Error("Production requires DATABASE_URL for persistent PostgreSQL storage.");
}
const databaseFile = process.env.DATABASE_FILE ?? path.join(projectRoot, ".data/lumen.sqlite");
const db = openDatabase(databaseFile);

if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  if (process.env.ADMIN_PASSWORD.length < 12) throw new Error("ADMIN_PASSWORD must be at least 12 characters.");
  const existing = db.prepare("SELECT id FROM users WHERE email=?").get(process.env.ADMIN_EMAIL.toLowerCase());
  if (!existing) {
    const result = db.prepare("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?, 'admin')")
      .run("Lumen Admin", process.env.ADMIN_EMAIL.toLowerCase(), bcrypt.hashSync(process.env.ADMIN_PASSWORD,12));
    db.prepare("INSERT INTO profiles(user_id,display_name,avatar) VALUES(?,?,?)").run(result.lastInsertRowid,"Lumen Admin","spark");
  }
}

// Seed a small, curated shelf of genuinely public-domain anime shorts. Each entry
// points straight to a video file; playback stays in Lumen's native HTML video player.
const personalAnime = [
  {
    slug:"namakura-gatana-1917", name:"Namakura Gatana (The Dull Sword)", year:1917, duration:"4m 19s",
    description:"One of the oldest surviving anime films. A hapless samurai buys a blunt sword and discovers that it is not quite the weapon he imagined.",
    videoUrl:"https://upload.wikimedia.org/wikipedia/commons/b/bf/Kouichi_Jun%27ichi_-_Namakura_Gatana_%281917%29_-_4-minute_restored_version.webm",
    posterUrl:"https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bf/Kouichi_Jun%27ichi_-_Namakura_Gatana_%281917%29_-_4-minute_restored_version.webm/330px-Kouichi_Jun%27ichi_-_Namakura_Gatana_%281917%29_-_4-minute_restored_version.webm.jpg",
    sourceUrl:"https://commons.wikimedia.org/wiki/File:Kouichi_Jun%27ichi_-_Namakura_Gatana_(1917)_-_4-minute_restored_version.webm",
    sourceId:"wikimedia-commons:namakura-gatana-1917",
    attribution:"Jun'ichi Kōuchi; digitized file hosted by Wikimedia Commons."
  },
  {
    slug:"kobu-tori-jiisan-1929", name:"Kobu-tori Jiisan", year:1929, duration:"10m 25s",
    description:"A classic Japanese animated folktale about an old man, a mysterious mountain gathering, and a remarkable encounter with the mountain spirits.",
    videoUrl:"https://upload.wikimedia.org/wikipedia/commons/3/32/Kobu-tori_Jiisan_%281929%29.webm",
    posterUrl:"https://thumb.wikimedia.org/wikipedia/commons/thumb/3/32/Kobu-tori_Jiisan_%281929%29.webm/330px-Kobu-tori_Jiisan_%281929%29.webm.jpg",
    sourceUrl:"https://commons.wikimedia.org/wiki/File:Kobu-tori_Jiisan_(1929).webm",
    sourceId:"wikimedia-commons:kobu-tori-jiisan-1929",
    attribution:"Chūzō Aoji and Yasuji Murata; digitized file hosted by Wikimedia Commons."
  },
  {
    slug:"old-man-goichi-1931", name:"Old Man Goichi", year:1931, duration:"11m 10s",
    description:"A charming early Japanese animated short by Sanae Yamamoto, preserved by the National Film Archive of Japan. This surviving version is silent.",
    videoUrl:"https://upload.wikimedia.org/wikipedia/commons/transcoded/8/8c/Sanae_Yamamoto-_Old_Man_Goichi_%281931%29.ogv/Sanae_Yamamoto-_Old_Man_Goichi_%281931%29.ogv.240p.vp9.webm",
    posterUrl:"https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Sanae_Yamamoto-_Old_Man_Goichi_%281931%29.ogv/330px--Sanae_Yamamoto-_Old_Man_Goichi_%281931%29.ogv.jpg",
    sourceUrl:"https://commons.wikimedia.org/wiki/File:Sanae_Yamamoto-_Old_Man_Goichi_(1931).ogv",
    sourceId:"wikimedia-commons:old-man-goichi-1931",
    attribution:"Sanae Yamamoto; digitized by the National Film Archive of Japan and hosted by Wikimedia Commons."
  },
  {
    slug:"my-big-emergency-1936", name:"My Big Emergency", year:1936, duration:"11m 24s",
    description:"A lively animated short by Sanae Yamamoto, preserved from the National Film Archive of Japan collection. This surviving version is silent.",
    videoUrl:"https://upload.wikimedia.org/wikipedia/commons/transcoded/4/4a/Sanae_Yamamoto-_My_Big_Emergency_%281936%29.ogv/Sanae_Yamamoto-_My_Big_Emergency_%281936%29.ogv.240p.vp9.webm",
    posterUrl:"https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4a/Sanae_Yamamoto-_My_Big_Emergency_%281936%29.ogv/500px-Sanae_Yamamoto-_My_Big_Emergency_%281936%29.ogv.jpg",
    sourceUrl:"https://commons.wikimedia.org/wiki/File:Sanae_Yamamoto-_My_Big_Emergency_(1936).ogv",
    sourceId:"wikimedia-commons:my-big-emergency-1936",
    attribution:"Sanae Yamamoto; digitized by the National Film Archive of Japan and hosted by Wikimedia Commons."
  },
  {
    slug:"the-quack-infantry-troop-1940", name:"The Quack Infantry Troop", year:1940, duration:"13m 19s",
    description:"A Japanese sound-era animated short in which a quarrel between ducklings and frogs escalates into a comical war. Preserved by the National Film Archive of Japan.",
    videoUrl:"https://upload.wikimedia.org/wikipedia/commons/transcoded/6/60/Mitsuyo_Seo-_The_Quack_Infantry_Troop_%281940%29.ogv/Mitsuyo_Seo-_The_Quack_Infantry_Troop_%281940%29.ogv.240p.vp9.webm",
    posterUrl:"https://upload.wikimedia.org/wikipedia/commons/thumb/6/60/Mitsuyo_Seo-_The_Quack_Infantry_Troop_%281940%29.ogv/500px-Mitsuyo_Seo-_The_Quack_Infantry_Troop_%281940%29.ogv.jpg",
    sourceUrl:"https://commons.wikimedia.org/wiki/File:Mitsuyo_Seo-_The_Quack_Infantry_Troop_(1940).ogv",
    sourceId:"wikimedia-commons:the-quack-infantry-troop-1940",
    attribution:"Mitsuyo Seo; digitized by the National Film Archive of Japan and hosted by Wikimedia Commons."
  },
  {
    slug:"arichan-the-ant-1941", name:"Arichan the Ant", year:1941, duration:"11m 24s",
    description:"A Japanese sound-era animated short about an ant who finds a violin and returns it to its owner. Preserved by the National Film Archive of Japan.",
    videoUrl:"https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c8/Mitsuyo_Seo-_Arichan_the_Ant_%281941%29.ogv/Mitsuyo_Seo-_Arichan_the_Ant_%281941%29.ogv.240p.vp9.webm",
    posterUrl:"https://upload.wikimedia.org/wikipedia/commons/thumb/c/c8/Mitsuyo_Seo-_Arichan_the_Ant_%281941%29.ogv/500px-Mitsuyo_Seo-_Arichan_the_Ant_%281941%29.ogv.jpg",
    sourceUrl:"https://commons.wikimedia.org/wiki/File:Mitsuyo_Seo-_Arichan_the_Ant_(1941).ogv",
    sourceId:"wikimedia-commons:arichan-the-ant-1941",
    attribution:"Mitsuyo Seo; digitized by the National Film Archive of Japan and hosted by Wikimedia Commons."
  }
];
for (const item of personalAnime) {
  db.prepare(`INSERT OR IGNORE INTO titles(slug,name,kind,year,genre,rating,duration,description,poster_url,backdrop_url,video_url,featured,status,source_provider,source_id,source_url,playback_type,license_name,license_url,attribution,rights_verified,playback_verified)
    VALUES(?,?,'movie',?,'Anime','NR',?,?,?,?,?,0,'published','direct',?,?,'file','Public Domain Mark 1.0','https://creativecommons.org/publicdomain/mark/1.0/',?,1,1)`)
    .run(item.slug,item.name,item.year,item.duration,item.description,item.posterUrl,item.posterUrl,item.videoUrl,item.sourceId,item.sourceUrl,item.attribution);

}

// Existing production rows were inserted before the browser-compatible streams were
// configured. INSERT OR IGNORE intentionally preserves title IDs, so repair their
// persisted media URLs explicitly on startup rather than leaving the old OGV URLs.
const animePlaybackRepairs = [
  {
    slug:"the-quack-infantry-troop-1940",
    videoUrl:"https://upload.wikimedia.org/wikipedia/commons/transcoded/6/60/Mitsuyo_Seo-_The_Quack_Infantry_Troop_%281940%29.ogv/Mitsuyo_Seo-_The_Quack_Infantry_Troop_%281940%29.ogv.240p.vp9.webm"
  },
  {
    slug:"arichan-the-ant-1941",
    videoUrl:"https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c8/Mitsuyo_Seo-_Arichan_the_Ant_%281941%29.ogv/Mitsuyo_Seo-_Arichan_the_Ant_%281941%29.ogv.240p.vp9.webm"
  }
];
const repairAnimePlayback = db.prepare("UPDATE titles SET video_url=?,playback_type='file',source_provider='direct',rights_verified=1,playback_verified=1,updated_at=CURRENT_TIMESTAMP WHERE slug=?");
for (const item of animePlaybackRepairs) repairAnimePlayback.run(item.videoUrl,item.slug);

class PersistentSessionStore extends session.Store {
  get(sid: string, callback: (error: unknown, sessionData?: session.SessionData | null) => void) {
    try {
      const row = db.prepare("SELECT sess,expires FROM sessions WHERE sid=?").get(sid) as {sess:string|session.SessionData;expires:number}|undefined;
      if (!row) return callback(null,null);
      if (row.expires <= Date.now()) { db.prepare("DELETE FROM sessions WHERE sid=?").run(sid); return callback(null,null); }
      callback(null,typeof row.sess==="string"?JSON.parse(row.sess):row.sess);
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
  store:new PersistentSessionStore(),
  secret:process.env.SESSION_SECRET ?? "local-development-only-secret-change-me",
  resave:false,
  saveUninitialized:false,
  cookie:{httpOnly:true,sameSite:"lax",secure:production,maxAge:14*86400000},
}));

if (production) app.set("trust proxy",1);

const findUser = db.prepare(`SELECT u.id,u.name,u.email,u.role,p.display_name AS "displayName",p.avatar,u.disabled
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
  titles.description,titles.poster_url AS "posterUrl",titles.backdrop_url AS "backdropUrl",titles.trailer_url AS "trailerUrl",
  CASE WHEN titles.source_provider!='' AND titles.rights_verified=1 AND titles.playback_verified=1 THEN 1 ELSE 0 END AS "hasPlayback",
  titles.cast_crew AS "castCrew",
  titles.source_provider AS "sourceProvider",titles.source_url AS "sourceUrl",titles.license_name AS "licenseName",
  titles.license_url AS "licenseUrl",titles.attribution,
  titles.featured,titles.status,titles.created_at AS "createdAt",titles.updated_at AS "updatedAt"
  FROM titles`;
const serializeTitle=(row:unknown)=>{
  const title=row as Record<string,unknown>&{featured:number;status:string};
  return {...title,featured:Boolean(title.featured)};
};
const playableTitlePredicate=`((titles.kind='movie' AND titles.source_provider!='' AND titles.rights_verified=1 AND titles.playback_verified=1)
  OR (titles.kind='series' AND EXISTS (
    SELECT 1 FROM seasons ps JOIN episodes pe ON pe.season_id=ps.id
    WHERE ps.series_id=titles.id AND pe.status='published' AND pe.source_provider!=''
      AND pe.rights_verified=1 AND pe.playback_verified=1
  )))`;
app.get("/api/health",(_req,res)=>{
  const dbOk=db.prepare("PRAGMA quick_check").get() as {quick_check:string};
  res.json({ok:true,status:"healthy",database:dbOk.quick_check==="ok",databaseConnected:Boolean(process.env.DATABASE_URL),databasePathConfigured:Boolean(process.env.DATABASE_FILE)});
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
  const row=db.prepare('SELECT id,password_hash AS "passwordHash",disabled FROM users WHERE email=?').get(email) as {id:number;passwordHash:string;disabled:number}|undefined;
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
  const row=db.prepare(`SELECT password_hash AS "passwordHash" FROM users WHERE id=?`).get(req.user!.id) as {passwordHash:string};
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
  const clauses=[`titles.status='published' AND ${playableTitlePredicate}`],params:unknown[]=[];
  if(q){clauses.push("(titles.name LIKE ? OR titles.genre LIKE ? OR titles.description LIKE ?)");const qLike=`%${q}%`;params.push(qLike,qLike,qLike);}
  if(kind){clauses.push("titles.kind=?");params.push(kind);}
  if(genre){clauses.push("titles.genre=?");params.push(genre);}
  const count=db.prepare(`SELECT COUNT(*) AS count FROM titles WHERE ${clauses.join(" AND ")}`).get(...params) as {count:number};
  const user=currentUser(req);
  const saved=user?new Set((db.prepare("SELECT title_id FROM watchlist WHERE user_id=?").all(user.id) as {title_id:number}[]).map(r=>r.title_id)):new Set();
  const relevance=q?`CASE WHEN titles.name=? COLLATE NOCASE THEN 0 WHEN titles.name LIKE ? COLLATE NOCASE THEN 1 WHEN titles.genre LIKE ? COLLATE NOCASE THEN 2 ELSE 3 END,`:"";
  const relevanceParams=q?[q,`${q}%`,`${q}%`]:[];
  const orderedRows=db.prepare(`${titleSelect} WHERE ${clauses.join(" AND ")} ORDER BY ${relevance}${sort} LIMIT ? OFFSET ?`)
    .all(...params,...relevanceParams,limit,offset) as Record<string,unknown>[];
  res.json({ok:true,titles:orderedRows.map(row=>({...serializeTitle(row),inWatchlist:saved.has(row.id as number)})),page,total:count.count,pages:Math.max(1,Math.ceil(count.count/limit))});
});
app.get("/api/genres",(_req,res)=>{
  const genres=db.prepare(`SELECT DISTINCT genre FROM titles WHERE status='published' AND ${playableTitlePredicate} ORDER BY genre`).all() as {genre:string}[];
  res.json({ok:true,genres:genres.map(row=>row.genre)});
});
app.get("/api/titles/:slug",(req,res)=>{
  const row=db.prepare(`${titleSelect} WHERE titles.slug=? AND titles.status='published' AND ${playableTitlePredicate}`).get(req.params.slug) as Record<string,unknown>|undefined;
  if(!row) return res.status(404).json({ok:false,error:"Title not found.",code:"NOT_FOUND"});
  const seasons=row.kind==="series"?db.prepare(`SELECT id,season_number AS "seasonNumber",title,description,artwork_url AS "artworkUrl",release_year AS "releaseYear" FROM seasons WHERE series_id=? ORDER BY season_number`).all(row.id):[];
  const user=currentUser(req),inWatchlist=user?Boolean(db.prepare("SELECT 1 FROM watchlist WHERE user_id=? AND title_id=?").get(user.id,row.id)):false;
  res.json({ok:true,title:{...serializeTitle(row),inWatchlist,seasons}});
});
app.get("/api/seasons/:id/episodes",(req,res)=>{
  const seasonId=Number(req.params.id);
  const season=db.prepare(`SELECT s.id,s.season_number AS "seasonNumber",s.title,s.description,s.artwork_url AS "artworkUrl",
    t.id AS "seriesId",t.slug AS "seriesSlug",t.name AS "seriesName" FROM seasons s JOIN titles t ON t.id=s.series_id WHERE s.id=? AND t.status='published'`).get(seasonId);
  if(!season) return res.status(404).json({ok:false,error:"Season not found.",code:"NOT_FOUND"});
  const episodes=db.prepare(`SELECT id,episode_number AS "episodeNumber",title,description,runtime,thumbnail_url AS "thumbnailUrl",
    CASE WHEN source_provider!='' AND rights_verified=1 AND playback_verified=1 THEN 1 ELSE 0 END AS "hasPlayback",
    source_provider AS "sourceProvider",license_name AS "licenseName",license_url AS "licenseUrl",attribution,playback_type AS "playbackType",
    status,release_date AS "releaseDate"
    FROM episodes WHERE season_id=? AND status='published' AND source_provider!='' AND rights_verified=1 AND playback_verified=1 ORDER BY episode_number`).all(seasonId);
  res.json({ok:true,season,episodes});
});
app.get("/api/playback/title/:slug",requireUser,(req,res)=>{
  const row=db.prepare(`SELECT id,video_url AS "playbackUrl",kind,playback_type AS "playbackType",
    source_provider AS "sourceProvider",source_url AS "sourceUrl",license_name AS "licenseName",license_url AS "licenseUrl",attribution
    FROM titles WHERE slug=? AND kind='movie' AND status='published' AND source_provider!='' AND rights_verified=1 AND playback_verified=1`).get(req.params.slug) as {id:number;playbackUrl:string;kind:string;playbackType:string;sourceProvider:string;sourceUrl:string;licenseName:string;licenseUrl:string;attribution:string}|undefined;
  if(!row)return res.status(404).json({ok:false,error:"Title not found.",code:"NOT_FOUND"});
  if(!["file","hls"].includes(row.playbackType)||!row.playbackUrl)
    return res.status(404).json({ok:false,error:"Only direct video files and HLS streams can play in Lumen.",code:"NO_PLAYBACK"});
  res.json({ok:true,playbackUrl:row.playbackUrl,playbackType:row.playbackType,sourceProvider:row.sourceProvider,sourceUrl:row.sourceUrl,licenseName:row.licenseName,licenseUrl:row.licenseUrl,attribution:row.attribution});
});
app.get("/api/playback/episodes/:id",requireUser,(req,res)=>{
  const row=db.prepare(`SELECT e.playback_url AS "playbackUrl",e.playback_type AS "playbackType",
    e.source_provider AS "sourceProvider",e.source_url AS "sourceUrl",e.license_name AS "licenseName",e.license_url AS "licenseUrl",e.attribution
    FROM episodes e JOIN seasons s ON s.id=e.season_id JOIN titles t ON t.id=s.series_id
    WHERE e.id=? AND e.status='published' AND t.status='published' AND e.source_provider!=''
      AND e.rights_verified=1 AND e.playback_verified=1`)
    .get(Number(req.params.id)) as {playbackUrl:string;playbackType:string;sourceProvider:string;sourceUrl:string;licenseName:string;licenseUrl:string;attribution:string}|undefined;
  if(!row)return res.status(404).json({ok:false,error:"Episode not found.",code:"NOT_FOUND"});
  if(!["file","hls"].includes(row.playbackType)||!row.playbackUrl)return res.status(404).json({ok:false,error:"Only direct video files and HLS streams can play in Lumen.",code:"NO_PLAYBACK"});
  res.json({ok:true,playbackUrl:row.playbackUrl,playbackType:row.playbackType,sourceProvider:row.sourceProvider,sourceUrl:row.sourceUrl,licenseName:row.licenseName,licenseUrl:row.licenseUrl,attribution:row.attribution});
});

app.get("/api/watchlist",requireUser,(req:AuthRequest,res)=>{
  const rows=db.prepare(`${titleSelect} JOIN watchlist w ON w.title_id=titles.id
    WHERE w.user_id=? AND titles.status='published' AND ${playableTitlePredicate} ORDER BY w.created_at DESC`).all(req.user!.id) as Record<string,unknown>[];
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
  const title=db.prepare(`SELECT id,kind FROM titles WHERE id=? AND status='published' AND ${playableTitlePredicate}`).get(titleId) as {id:number;kind:string}|undefined; if(!title)return res.status(404).json({ok:false,error:"Playable title not found.",code:"NOT_FOUND"});
  if(episodeId){const episode=db.prepare(`SELECT e.id FROM episodes e JOIN seasons s ON s.id=e.season_id
    WHERE e.id=? AND s.series_id=? AND e.status='published' AND e.source_provider!=''
      AND e.rights_verified=1 AND e.playback_verified=1`).get(episodeId,titleId);if(!episode||title.kind!=="series")return res.status(404).json({ok:false,error:"Episode not found for this series.",code:"NOT_FOUND"});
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
  const rows=db.prepare(`SELECT pp.*,titles.name,titles.slug,titles.poster_url AS "posterUrl",titles.backdrop_url AS "backdropUrl",titles.kind,
    episodes.title AS "episodeTitle",episodes.id AS "episodeId" FROM playback_progress pp
    JOIN titles ON titles.id=pp.title_id LEFT JOIN episodes ON episodes.id=pp.episode_id
    WHERE pp.user_id=? AND pp.completed=0 AND titles.status='published' AND ${playableTitlePredicate}
      AND pp.rowid=(SELECT latest.rowid FROM playback_progress latest
        WHERE latest.user_id=pp.user_id AND latest.title_id=pp.title_id AND latest.episode_id IS pp.episode_id
        ORDER BY latest.updated_at DESC,latest.rowid DESC LIMIT 1)
    ORDER BY pp.updated_at DESC LIMIT 20`).all(req.user!.id) as Record<string,unknown>[];
  res.json({ok:true,titles:rows});
});
app.get("/api/history",requireUser,(req:AuthRequest,res)=>{
  const rows=db.prepare(`SELECT pp.*,titles.name,titles.slug,titles.kind,episodes.title AS "episodeTitle" FROM playback_progress pp
    JOIN titles ON titles.id=pp.title_id LEFT JOIN episodes ON episodes.id=pp.episode_id
    WHERE pp.user_id=? AND titles.status='published' AND ${playableTitlePredicate}
    ORDER BY pp.updated_at DESC LIMIT 100`).all(req.user!.id);
  res.json({ok:true,history:rows});
});
app.delete("/api/progress/:titleId",requireUser,(req:AuthRequest,res)=>{
  db.prepare("DELETE FROM playback_progress WHERE user_id=? AND title_id=?").run(req.user!.id,Number(req.params.titleId));
  res.status(204).end();
});

app.get("/api/admin/summary",requireAdmin,(_req,res)=>{
  const counts=db.prepare(`SELECT
    (SELECT COUNT(*) FROM titles) titles,
    (SELECT COUNT(*) FROM titles WHERE kind='movie') movies,
    (SELECT COUNT(*) FROM titles WHERE kind='series') series,
    (SELECT COUNT(*) FROM seasons) seasons,
    (SELECT COUNT(*) FROM episodes) episodes,
    (SELECT COUNT(*) FROM users WHERE role='member' AND disabled=0) members,
    (SELECT COUNT(*) FROM users) totalUsers,
    (SELECT COUNT(*) FROM users WHERE role='admin') admins,
    (SELECT COUNT(*) FROM users WHERE disabled=1) disabled,
    (SELECT COUNT(*) FROM titles WHERE status='published') published,
    (SELECT COUNT(*) FROM titles WHERE status='draft') drafts`).get();
  res.json({ok:true,counts});
});
app.get("/api/admin/titles",requireAdmin,(_req,res)=>{
  const rows=db.prepare(`SELECT titles.id,titles.slug,titles.name,titles.kind,titles.year,titles.genre,titles.rating,titles.duration,
    titles.description,titles.poster_url AS "posterUrl",titles.backdrop_url AS "backdropUrl",titles.trailer_url AS "trailerUrl",
    titles.video_url AS "videoUrl",titles.featured,titles.status,titles.source_provider AS "sourceProvider",
    titles.source_id AS "sourceId",titles.source_url AS "sourceUrl",titles.license_name AS "licenseName",titles.license_url AS "licenseUrl",
    titles.attribution,titles.rights_verified AS "rightsVerified",titles.playback_verified AS "playbackVerified",
    titles.cast_crew AS "castCrew",titles.created_at AS "createdAt",titles.updated_at AS "updatedAt"
    FROM titles ORDER BY titles.updated_at DESC`).all() as Record<string,unknown>[];
  res.json({ok:true,titles:rows.map(serializeTitle)});
});
app.get("/api/admin/members",requireAdmin,(req,res)=>{
  const q=typeof req.query.q==="string"?req.query.q.trim():"";
  const rows=q?db.prepare(`SELECT u.id,u.name,u.email,u.role,u.disabled,u.created_at AS "createdAt",p.display_name AS "displayName",p.avatar
    FROM users u LEFT JOIN profiles p ON p.user_id=u.id WHERE u.name LIKE ? OR u.email LIKE ? ORDER BY u.created_at DESC`).all(`%${q}%`,`%${q}%`)
    :db.prepare(`SELECT u.id,u.name,u.email,u.role,u.disabled,u.created_at AS "createdAt",p.display_name AS "displayName",p.avatar
      FROM users u LEFT JOIN profiles p ON p.user_id=u.id ORDER BY u.created_at DESC`).all();
  res.json({ok:true,members:rows});
});
app.post("/api/admin/providers/direct",requireAdmin,rateLimit(30,60*1000),(req,res)=>{
  const kind=req.body.kind,playbackType=req.body.playbackType,mediaUrl=text(req.body,"mediaUrl",2000,8);
  if(!["movie","episode"].includes(String(kind))||!["file","hls"].includes(String(playbackType))||!mediaUrl||!validUrl(mediaUrl,false))
    return res.status(400).json({ok:false,error:"Enter a valid HTTPS/HTTP MP4 or HLS stream URL and playback type.",code:"VALIDATION"});
  if(req.body.rightsConfirmed!==true||req.body.playbackConfirmed!==true||req.body.completenessConfirmed!==true)
    return res.status(400).json({ok:false,error:"Confirm you have permission to use this source, that it plays, and that it is the complete film or episode.",code:"REVIEW_REQUIRED"});
  const sourceId=crypto.createHash("sha256").update(mediaUrl).digest("hex");
  const sourceValues=["direct",sourceId,mediaUrl,playbackType,"Personal library source","User-supplied media"];
  if(kind==="movie"){
    const name=text(req.body,"name",100,1),genre=text(req.body,"genre",50,1),description=text(req.body,"description",1200,1);
    const year=Number(req.body.year),posterUrl=text(req.body,"posterUrl",1000,1),backdropUrl=text(req.body,"backdropUrl",1000,1);
    if(!name||!genre||!description||!Number.isInteger(year)||year<1888||year>new Date().getFullYear()+2||!posterUrl||!backdropUrl||!validUrl(posterUrl)||!validUrl(backdropUrl))
      return res.status(400).json({ok:false,error:"Complete the title, genre, description, year, poster, and backdrop fields.",code:"VALIDATION"});
    try{
      const duration=text(req.body,"duration",30,0)??"";
      const result=db.prepare(`INSERT INTO titles(slug,name,kind,year,genre,rating,duration,description,poster_url,backdrop_url,video_url,status,source_provider,source_id,source_url,playback_type,license_name,attribution,rights_verified,playback_verified)
        VALUES(?,?,'movie',?,?,'Unrated',?,?,?,?,?,'draft',?,?,?,?,?,?,1,1)`)
        .run(uniqueSlug(name),name,year,genre,duration,description,posterUrl,backdropUrl,mediaUrl,...sourceValues);
      return res.status(201).json({ok:true,kind:"movie",id:Number(result.lastInsertRowid),status:"draft"});
    }catch(error){if(error instanceof Error&&error.message.includes("UNIQUE"))return res.status(409).json({ok:false,error:"This stream is already in the library.",code:"CONFLICT"});throw error}
  }
  const seasonId=Number(req.body.seasonId),episodeNumber=Number(req.body.episodeNumber),name=text(req.body,"name",100,1);
  const description=text(req.body,"description",1200,0)??"",runtime=text(req.body,"duration",30,0)??"",thumbnailUrl=text(req.body,"posterUrl",1000,1);
  if(!db.prepare("SELECT id FROM seasons WHERE id=?").get(seasonId)||!Number.isInteger(episodeNumber)||episodeNumber<1||!name||!thumbnailUrl||!validUrl(thumbnailUrl))
    return res.status(400).json({ok:false,error:"Choose a season and provide an episode number, title, and thumbnail URL.",code:"VALIDATION"});
  try{
    const result=db.prepare(`INSERT INTO episodes(season_id,episode_number,title,description,runtime,thumbnail_url,playback_url,status,source_provider,source_id,source_url,playback_type,license_name,attribution,rights_verified,playback_verified)
      VALUES(?,?,?,?,?,?,?,'draft',?,?,?,?,?,?,1,1)`)
      .run(seasonId,episodeNumber,name,description,runtime,thumbnailUrl,mediaUrl,...sourceValues);
    return res.status(201).json({ok:true,kind:"episode",id:Number(result.lastInsertRowid),status:"draft"});
  }catch(error){if(error instanceof Error&&error.message.includes("UNIQUE"))return res.status(409).json({ok:false,error:"This stream or episode number is already in the library.",code:"CONFLICT"});throw error}
});

app.get("/api/admin/imports/recent",requireAdmin,(_req,res)=>{
  const rows=db.prepare(`SELECT id,kind,name,"sourceProvider","sourceId","sourceUrl","playbackUrl","playbackType","licenseName","licenseUrl",attribution,
    "rightsVerified","playbackVerified",status,"createdAt" FROM (
      SELECT id,'movie' AS kind,name,source_provider AS "sourceProvider",source_id AS "sourceId",source_url AS "sourceUrl",
        video_url AS "playbackUrl",playback_type AS "playbackType",
        license_name AS "licenseName",license_url AS "licenseUrl",attribution,rights_verified AS "rightsVerified",
        playback_verified AS "playbackVerified",status,created_at AS "createdAt"
        FROM titles WHERE source_provider!=''
      UNION ALL
      SELECT e.id,'episode' AS kind,e.title AS name,e.source_provider AS "sourceProvider",e.source_id AS "sourceId",
        e.source_url AS "sourceUrl",e.playback_url AS "playbackUrl",e.playback_type AS "playbackType",
        e.license_name AS "licenseName",e.license_url AS "licenseUrl",e.attribution,
        e.rights_verified AS "rightsVerified",e.playback_verified AS "playbackVerified",e.status,e.created_at AS "createdAt"
        FROM episodes e WHERE e.source_provider!=''
    ) ORDER BY "createdAt" DESC LIMIT 20`).all();
  res.json({ok:true,imports:rows});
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
function titleHasVerifiedPlayback(id:number,kind:string):boolean{
  if(kind==="movie")return Boolean(db.prepare(`SELECT id FROM titles WHERE id=? AND source_provider!=''
    AND rights_verified=1 AND playback_verified=1`).get(id));
  return Boolean(db.prepare(`SELECT 1 FROM seasons s JOIN episodes e ON e.season_id=s.id
    WHERE s.series_id=? AND e.status='published' AND e.source_provider!=''
      AND e.rights_verified=1 AND e.playback_verified=1 LIMIT 1`).get(id));
}
function validateTitle(body:Record<string,unknown>) {
  const name=text(body,"name",100,1),genre=text(body,"genre",50,1),rating=text(body,"rating",12,1),duration=text(body,"duration",30,0);
  const description=text(body,"description",1200,1),posterUrl=text(body,"posterUrl",500,1),backdropUrl=text(body,"backdropUrl",500,1);
  const castCrew=body.castCrew===undefined?"":text(body,"castCrew",600,0);
  const trailerUrl=typeof body.trailerUrl==="string"&&body.trailerUrl.length<=1000?body.trailerUrl.trim():null;
  const videoUrl=typeof body.videoUrl==="string"&&body.videoUrl.length<=1000?body.videoUrl.trim():null;
  const kind=body.kind==="movie"||body.kind==="series"?body.kind:null,status=body.status==="draft"||body.status==="published"?body.status:null;
  const year=Number(body.year);
  if(!name||!genre||!rating||duration===null||!description||!posterUrl||!backdropUrl||castCrew===null||trailerUrl===null||videoUrl===null||!kind||!status)
    return {error:"Complete every required field with a valid value."};
  if(!Number.isInteger(year)||year<1888||year>new Date().getFullYear()+2)return {error:"Enter a valid release year."};
  if(!validUrl(posterUrl)||!validUrl(backdropUrl)||(trailerUrl&&!validUrl(trailerUrl,false))||(videoUrl&&!validUrl(videoUrl,false)))
    return {error:"Enter valid HTTP(S) media URLs or app-relative artwork paths."};
  if(typeof body.featured!=="boolean")return {error:"Choose whether this title is featured."};
  return {title:{name,kind,year,genre,rating,duration,description,posterUrl,backdropUrl,trailerUrl,videoUrl,castCrew,status,featured:body.featured as boolean}};
}

app.post("/api/admin/titles",requireAdmin,(req,res)=>{
  const validation=validateTitle(req.body);if("error"in validation)return res.status(400).json({ok:false,error:validation.error,code:"VALIDATION"});
  const data=validation.title;
  if(data.status==="published")return res.status(400).json({ok:false,error:"Import and verify licensed playback before publishing.",code:"UNVERIFIED_MEDIA"});
  const create=db.transaction(()=>{
    if(data.featured)db.prepare("UPDATE titles SET featured=0").run();
    return db.prepare(`INSERT INTO titles(slug,name,kind,year,genre,rating,duration,description,poster_url,backdrop_url,trailer_url,video_url,cast_crew,featured,status)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(uniqueSlug(data.name),data.name,data.kind,data.year,data.genre,data.rating,data.duration,data.description,data.posterUrl,data.backdropUrl,data.trailerUrl,data.videoUrl,data.castCrew,data.featured?1:0,data.status);
  });
  const result=create(),title=db.prepare(`${titleSelect} WHERE titles.id=?`).get(result.lastInsertRowid);
  res.status(201).json({ok:true,title:serializeTitle(title)});
});
app.put("/api/admin/titles/:id",requireAdmin,(req,res)=>{
  const id=Number(req.params.id),existing=db.prepare("SELECT id,kind,source_provider,video_url FROM titles WHERE id=?").get(id) as {id:number;kind:string;source_provider:string;video_url:string}|undefined;
  if(!existing)return res.status(404).json({ok:false,error:"Title not found.",code:"NOT_FOUND"});
  const validation=validateTitle(req.body);if("error"in validation)return res.status(400).json({ok:false,error:validation.error,code:"VALIDATION"});
  const data=validation.title;
  if(existing.source_provider&&(data.kind!==existing.kind||data.videoUrl!==existing.video_url))
    return res.status(400).json({ok:false,error:"Provider-managed playback cannot be changed in the metadata form.",code:"SOURCE_MANAGED"});
  if(data.status==="published"&&!titleHasVerifiedPlayback(id,data.kind))
    return res.status(400).json({ok:false,error:"Import and verify licensed playback before publishing.",code:"UNVERIFIED_MEDIA"});
  db.transaction(()=>{
    if(data.featured)db.prepare("UPDATE titles SET featured=0 WHERE id!=?").run(id);
    db.prepare(`UPDATE titles SET name=?,slug=?,kind=?,year=?,genre=?,rating=?,duration=?,description=?,poster_url=?,backdrop_url=?,
      trailer_url=?,video_url=?,cast_crew=?,featured=?,status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(data.name,uniqueSlug(data.name,id),data.kind,data.year,data.genre,data.rating,data.duration,data.description,data.posterUrl,data.backdropUrl,data.trailerUrl,data.videoUrl,data.castCrew,data.featured?1:0,data.status,id);
  })();
  res.json({ok:true,title:serializeTitle(db.prepare(`${titleSelect} WHERE titles.id=?`).get(id))});
});
app.delete("/api/admin/titles/:id",requireAdmin,(req,res)=>{
  const result=db.prepare("DELETE FROM titles WHERE id=?").run(Number(req.params.id));
  if(!result.changes)return res.status(404).json({ok:false,error:"Title not found.",code:"NOT_FOUND"});
  res.status(204).end();
});

app.get("/api/admin/titles/:id/seasons",requireAdmin,(req,res)=>{
  const seasons=db.prepare(`SELECT id,season_number AS "seasonNumber",title,description,artwork_url AS "artworkUrl",release_year AS "releaseYear"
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
  if(artworkUrl&&!validUrl(artworkUrl)||releaseYear!==null&&(!Number.isInteger(releaseYear)||releaseYear<1888||releaseYear>new Date().getFullYear()+2))return res.status(400).json({ok:false,error:"Enter valid season artwork and release year.",code:"VALIDATION"});
  try{
    db.prepare("UPDATE seasons SET season_number=?,title=?,description=?,artwork_url=?,release_year=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").run(number,title,description,artworkUrl,releaseYear,id);
    res.json({ok:true});
  }catch(error){if(error instanceof Error&&error.message.includes("UNIQUE"))return res.status(409).json({ok:false,error:"That season number already exists.",code:"CONFLICT"});throw error}
});
app.delete("/api/admin/seasons/:id",requireAdmin,(req,res)=>{
  const result=db.prepare("DELETE FROM seasons WHERE id=?").run(Number(req.params.id));if(!result.changes)return res.status(404).json({ok:false,error:"Season not found.",code:"NOT_FOUND"});res.status(204).end();
});

app.get("/api/admin/seasons/:id/episodes",requireAdmin,(req,res)=>{
  res.json({ok:true,episodes:db.prepare(`SELECT id,episode_number AS "episodeNumber",title,description,runtime,thumbnail_url AS "thumbnailUrl",
    playback_url AS "playbackUrl",status,release_date AS "releaseDate",source_provider AS "sourceProvider",source_id AS "sourceId",
    source_url AS "sourceUrl",license_name AS "licenseName",license_url AS "licenseUrl",attribution,
    rights_verified AS "rightsVerified",playback_verified AS "playbackVerified"
    FROM episodes WHERE season_id=? ORDER BY episode_number`).all(Number(req.params.id))});
});
app.post("/api/admin/seasons/:id/episodes",requireAdmin,(req,res)=>{
  const seasonId=Number(req.params.id);if(!db.prepare("SELECT id FROM seasons WHERE id=?").get(seasonId))return res.status(404).json({ok:false,error:"Season not found.",code:"NOT_FOUND"});
  const number=Number(req.body.episodeNumber),title=text(req.body,"title",100,1),description=text(req.body,"description",1200,0)??"",runtime=text(req.body,"runtime",30,0)??"",thumbnailUrl=typeof req.body.thumbnailUrl==="string"?req.body.thumbnailUrl.trim(): "",playbackUrl=typeof req.body.playbackUrl==="string"?req.body.playbackUrl.trim(): "",status="draft",releaseDate=typeof req.body.releaseDate==="string"?req.body.releaseDate:null;
  if(!title||!Number.isInteger(number)||number<1)return res.status(400).json({ok:false,error:"Episode title and a positive episode number are required.",code:"VALIDATION"});
  if(thumbnailUrl&&!validUrl(thumbnailUrl)||(playbackUrl&&!validUrl(playbackUrl,false)))return res.status(400).json({ok:false,error:"Enter valid HTTP(S) media URLs or app-relative artwork.",code:"VALIDATION"});
  try{const result=db.prepare(`INSERT INTO episodes(season_id,episode_number,title,description,runtime,thumbnail_url,playback_url,status,release_date)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(seasonId,number,title,description,runtime,thumbnailUrl,playbackUrl,status,releaseDate);res.status(201).json({ok:true,episodeId:Number(result.lastInsertRowid)});}
  catch(error){if(error instanceof Error&&error.message.includes("UNIQUE"))return res.status(409).json({ok:false,error:"That episode number already exists.",code:"CONFLICT"});throw error;}
});
app.put("/api/admin/episodes/:id",requireAdmin,(req,res)=>{
  const id=Number(req.params.id),existing=db.prepare("SELECT id,source_provider,playback_url,rights_verified,playback_verified FROM episodes WHERE id=?").get(id) as {id:number;source_provider:string;playback_url:string;rights_verified:number;playback_verified:number}|undefined;if(!existing)return res.status(404).json({ok:false,error:"Episode not found.",code:"NOT_FOUND"});
  const number=Number(req.body.episodeNumber),title=text(req.body,"title",100,1),description=text(req.body,"description",1200,0)??"",runtime=text(req.body,"runtime",30,0)??"",thumbnailUrl=typeof req.body.thumbnailUrl==="string"?req.body.thumbnailUrl.trim(): "",playbackUrl=typeof req.body.playbackUrl==="string"?req.body.playbackUrl.trim(): "",status=req.body.status==="draft"||req.body.status==="published"?req.body.status:"published",releaseDate=typeof req.body.releaseDate==="string"?req.body.releaseDate:null;
  if(!title||!Number.isInteger(number)||number<1)return res.status(400).json({ok:false,error:"Episode title and a positive episode number are required.",code:"VALIDATION"});
  if(thumbnailUrl&&!validUrl(thumbnailUrl)||(playbackUrl&&!validUrl(playbackUrl,false)))return res.status(400).json({ok:false,error:"Enter valid HTTP(S) media URLs or app-relative artwork.",code:"VALIDATION"});
  if(existing.source_provider&&playbackUrl!==existing.playback_url)return res.status(400).json({ok:false,error:"Provider-managed playback cannot be changed in the episode form.",code:"SOURCE_MANAGED"});
  if(status==="published"&&(!existing.source_provider||existing.rights_verified!==1||existing.playback_verified!==1))
    return res.status(400).json({ok:false,error:"Import and verify licensed playback before publishing.",code:"UNVERIFIED_MEDIA"});
  try{
    db.prepare(`UPDATE episodes SET episode_number=?,title=?,description=?,runtime=?,thumbnail_url=?,playback_url=?,status=?,release_date=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
      .run(number,title,description,runtime,thumbnailUrl,playbackUrl,status,releaseDate,id);
    res.json({ok:true});
  }catch(error){if(error instanceof Error&&error.message.includes("UNIQUE"))return res.status(409).json({ok:false,error:"That episode number already exists.",code:"CONFLICT"});throw error}
});
app.delete("/api/admin/episodes/:id",requireAdmin,(req,res)=>{
  const result=db.prepare("DELETE FROM episodes WHERE id=?").run(Number(req.params.id));if(!result.changes)return res.status(404).json({ok:false,error:"Episode not found.",code:"NOT_FOUND"});res.status(204).end();
});

app.use((error:unknown,_req:Request,res:Response,_next:NextFunction)=>{
  console.error(error);
  res.status(500).json({ok:false,error:"Something went wrong. Please try again.",code:"INTERNAL_ERROR"});
});

const port=Number(process.env.PORT??3001);
app.use("/api",(_req,res)=>res.status(404).json({ok:false,error:"API endpoint not found.",code:"NOT_FOUND"}));
if(production){
  app.use(express.static(path.join(projectRoot,"dist")));
  app.get("*",(_req,res)=>res.sendFile(path.join(projectRoot,"dist","index.html")));
}
const host=production?"0.0.0.0":"127.0.0.1";
app.listen(port,host,()=>console.log(`Lumen API listening on ${host}:${port}`));
