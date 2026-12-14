import { useEffect, useMemo, useRef, useState } from "react";
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, Clapperboard, Film, Info, LogOut, Menu, Play, Plus, Search, Settings, Shield, Trash2, Tv, X } from "lucide-react";

type User={id:number;name:string;email:string;role:"member"|"admin";displayName:string;avatar:string;disabled:number};
type Title={id:number;slug:string;name:string;kind:"movie"|"series";year:number;genre:string;rating:string;duration:string;description:string;posterUrl:string;backdropUrl:string;trailerUrl:string;videoUrl:string;hasPlayback?:boolean;featured:boolean;status:"draft"|"published";inWatchlist?:boolean;createdAt?:string};
type Season={id:number;seasonNumber:number;title:string;description:string;artworkUrl:string;releaseYear:number|null};
type Episode={id:number;episodeNumber:number;title:string;description:string;runtime:string;thumbnailUrl:string;playbackUrl?:string;hasPlayback:boolean;status:"draft"|"published";releaseDate:string|null};

async function api<T>(url:string,init?:RequestInit):Promise<T>{
  const response=await fetch(url,{...init,headers:{"Content-Type":"application/json",...init?.headers},credentials:"same-origin"});
  if(!response.ok){const body=await response.json().catch(()=>({error:"Something went wrong."}));throw new Error(body.error??"Something went wrong.");}
  return response.status===204?undefined as T:response.json();
}
function useLoadUser(){const [user,setUser]=useState<User|null>(null);useEffect(()=>{api<{user:User|null}>("/api/me").then(d=>setUser(d.user)).catch(()=>setUser(null));},[]);return [user,setUser] as const;}

export default function App(){return <BrowserRouter><AppRoutes/></BrowserRouter>}
function AppRoutes(){
  const [user,setUser]=useLoadUser(),[titles,setTitles]=useState<Title[]>([]),[toast,setToast]=useState(""),[authOpen,setAuthOpen]=useState(false),[authMode,setAuthMode]=useState<"login"|"register">("login"),[mobile,setMobile]=useState(false);
  const loadTitles=async()=>{const data=await api<{titles:Title[]}>("/api/titles?limit=100");setTitles(data.titles)};
  useEffect(()=>{void loadTitles()},[]);
  useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(""),3500);return()=>clearTimeout(t)}},[toast]);
  const toggleList=async(title:Title):Promise<boolean>=>{
    if(!user){setAuthOpen(true);return false}
    try{await api(`/api/watchlist/${title.id}`,{method:title.inWatchlist?"DELETE":"POST"});setTitles(v=>v.map(t=>t.id===title.id?{...t,inWatchlist:!t.inWatchlist}:t));setToast(title.inWatchlist?"Removed from My List":"Added to My List")}
    catch(error){setToast(error instanceof Error?error.message:"Unable to update My List");return false}
    return true;
  };
  const signOut=async()=>{await api("/api/auth/logout",{method:"POST"}).catch(()=>{});setUser(null);setToast("Signed out");window.location.href="/"};
  return <div className="app-shell">
    <Header user={user} onAuth={()=>setAuthOpen(true)} onSignOut={signOut} mobile={mobile} setMobile={setMobile}/>
    <Routes>
      <Route path="/" element={<Home titles={titles} user={user} onToggle={toggleList} onPlay={()=>{}}/>}/>
      <Route path="/movies" element={<Catalog kind="movie" titles={titles} onToggle={toggleList}/>}/>
      <Route path="/series" element={<Catalog kind="series" titles={titles} onToggle={toggleList}/>}/>
      <Route path="/list" element={user?<Catalog kind="watchlist" titles={titles.filter(t=>t.inWatchlist)} onToggle={toggleList}/>:<Navigate to="/login"/>}/>
      <Route path="/account" element={user?<Account user={user} setUser={setUser} onToast={setToast} onSignOut={signOut}/>:<Navigate to="/login"/>}/>
      <Route path="/login" element={<AuthPage mode="login" setUser={setUser} onToast={setToast}/>}/>
      <Route path="/register" element={<AuthPage mode="register" setUser={setUser} onToast={setToast}/>}/>
      <Route path="/title/:slug" element={<TitleDetail user={user} onToggle={toggleList} onToast={setToast}/>}/>
      <Route path="/play/:slug" element={user?<PlayerPage/>:<Navigate to="/login"/>}/>
      <Route path="/studio/*" element={user?.role==="admin"?<Studio onToast={setToast} onUpdated={loadTitles}/>:<Navigate to="/"/>}/>
      <Route path="*" element={<NotFound/>}/>
    </Routes>
    {authOpen&&<AuthModal mode={authMode} setMode={setAuthMode} close={()=>setAuthOpen(false)} setUser={setUser} onToast={setToast}/>}
    {toast&&<div className="toast"><span className="toast-check"><Check size={14}/></span>{toast}</div>}
  </div>
}

function Header({user,onAuth,mobile,setMobile}:{user:User|null;onAuth:()=>void;onSignOut:()=>void;mobile:boolean;setMobile:(v:boolean)=>void}){
  const [search,setSearch]=useState(""),navigate=useNavigate();
  const submit=(e:React.FormEvent)=>{e.preventDefault();navigate(search.trim()?`/?q=${encodeURIComponent(search.trim())}`:"/");};
  return <header className="topbar">
    <Link className="brand" to="/" aria-label="Lumen home"><span className="brand-mark"><span/></span><span className="brand-word">lumen</span></Link>
    <nav className={`main-nav ${mobile?"mobile-open":""}`}>
      <NavLink className={({isActive})=>isActive?"nav-link selected":"nav-link"} to="/" end onClick={()=>setMobile(false)}>Home</NavLink>
      <NavLink className={({isActive})=>isActive?"nav-link selected":"nav-link"} to="/movies" onClick={()=>setMobile(false)}>Movies</NavLink>
      <NavLink className={({isActive})=>isActive?"nav-link selected":"nav-link"} to="/series" onClick={()=>setMobile(false)}>Series</NavLink>
      <NavLink className={({isActive})=>isActive?"nav-link selected":"nav-link"} to="/list" onClick={()=>setMobile(false)}>My List</NavLink>
      {user?.role==="admin"&&<NavLink className={({isActive})=>isActive?"nav-link selected admin-link":"nav-link admin-link"} to="/studio" onClick={()=>setMobile(false)}><Shield size={14}/>Studio</NavLink>}
    </nav>
    <div className="top-actions">
      <form className="search-box" onSubmit={submit}><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Titles, genres..." aria-label="Search titles"/>{search&&<button type="button" className="icon-button clear-search" onClick={()=>setSearch("")} aria-label="Clear search"><X size={14}/></button>}</form>
      {user?<Link className="profile-button" to="/account" aria-label="Open account"><span className="avatar">{user.avatar==="spark"?"L":user.displayName.charAt(0).toUpperCase()}</span><ChevronDown size={14}/></Link>:<button className="sign-in" onClick={onAuth}>Sign in</button>}
      <button className="mobile-toggle icon-button" onClick={()=>setMobile(!mobile)} aria-label="Toggle menu"><Menu size={20}/></button>
    </div>
  </header>
}

function Home({titles,user,onToggle}:{titles:Title[];user:User|null;onToggle:(t:Title)=>Promise<boolean>;onPlay:(t:Title)=>void}){
  const location=useLocation(),params=new URLSearchParams(location.search),query=params.get("q")?.trim().toLowerCase()??"",searchTitles=query?titles.filter(t=>`${t.name} ${t.genre} ${t.description}`.toLowerCase().includes(query)):titles;
  const [featuredIndex,setFeaturedIndex]=useState(0),[continueTitles,setContinueTitles]=useState<Record<string,unknown>[]>([]);
  const feature=useMemo(()=>titles.filter(t=>t.featured),[titles]);const hero=feature[featuredIndex%Math.max(feature.length,1)]??titles[0];
  useEffect(()=>{if(!user){setContinueTitles([]);return}api<{titles:Record<string,unknown>[]}>("/api/progress/continue").then(d=>setContinueTitles(d.titles)).catch(()=>setContinueTitles([]))},[user]);
  if(!titles.length)return <main className="catalog-page"><SkeletonHero/><EmptyState title="The library is getting ready" detail="Add your first title in Studio."/></main>
  if(query)return <main className="catalog-page"><div className="catalog-heading"><div><span className="eyebrow">DISCOVER</span><h1>Search results</h1><p>{searchTitles.length} title{searchTitles.length===1?"":"s"} for "{params.get("q")}"</p></div></div>{searchTitles.length?<div className="poster-grid">{searchTitles.map(t=><PosterCard key={t.id} title={t} onToggle={onToggle}/>)}</div>:<EmptyState title="No stories found" detail="Try another title, genre, or keyword"/>}</main>
  return <>
    {hero&&<Hero title={hero} onToggle={onToggle} onPrevious={()=>setFeaturedIndex(v=>v<=0?feature.length-1:v-1)} onNext={()=>setFeaturedIndex(v=>(v+1)%feature.length)} index={feature.length>1?featuredIndex%feature.length:-1}/>}
    <main className="home-content">
      {continueTitles.length>0&&<ContentRow title="Continue Watching" subtitle="Pick up where you left off" titles={continueTitles.map(r=>({id:r.title_id as number,slug:r.slug as string,name:r.name as string,kind:r.kind as "movie"|"series",year:0,genre:"",rating:"",duration:"",description:"",posterUrl:r.posterUrl as string,backdropUrl:r.backdropUrl as string,trailerUrl:"",videoUrl:"",featured:false,status:"published"}))} onToggle={onToggle}/>}
      <ContentRow title="Recently added" subtitle="Fresh stories in the Lumen library" titles={[...titles].sort((a,b)=>(b.createdAt??"").localeCompare(a.createdAt??"")).slice(0,12)} onToggle={onToggle}/>
      <ContentRow title="Movies" subtitle="Feature films for every mood" titles={titles.filter(t=>t.kind==="movie").slice(0,12)} onToggle={onToggle} more="/movies"/>
      <ContentRow title="Series" subtitle="New worlds to settle into" titles={titles.filter(t=>t.kind==="series").slice(0,12)} onToggle={onToggle} more="/series"/>
    </main><Footer/>
  </>
}
function Hero({title,onToggle,onPrevious,onNext,index}:{title:Title;onToggle:(t:Title)=>Promise<boolean>;onPrevious:()=>void;onNext:()=>void;index:number}){
  const navigate=useNavigate();
  return <section className="hero" style={{backgroundImage:`linear-gradient(90deg,#090b10 1%,rgba(9,11,16,.91) 27%,rgba(9,11,16,.35) 61%,rgba(9,11,16,.08) 100%),linear-gradient(0deg,#090b10 0%,transparent 42%),url("${title.backdropUrl}")`}}>
    <div className="hero-content"><div className="hero-kicker"><span className="lumen-dot"/>FEATURED TITLE<span className="kicker-line"/></div><h1>{title.name}</h1><p className="hero-description">{title.description}</p><div className="title-meta"><span>{title.year}</span><span className="rating-badge">{title.rating}</span><span>{title.duration}</span><span className="genre-pill">{title.genre}</span></div><div className="hero-actions"><button className="primary-button" onClick={()=>navigate(`/title/${title.slug}`)}><Info size={16}/>Explore title<ArrowRight size={16}/></button><button className="circle-button" onClick={()=>onToggle(title)} aria-label={title.inWatchlist?"Remove from My List":"Add to My List"}>{title.inWatchlist?<Check size={19}/>:<Plus size={19}/>}</button></div></div>
    {index!==-1&&<div className="carousel-controls"><button onClick={onPrevious} aria-label="Previous featured title"><ChevronLeft size={18}/></button><span>{String(index+1).padStart(2,"0")}</span><button onClick={onNext} aria-label="Next featured title"><ChevronRight size={18}/></button></div>}
  </section>
}
function ContentRow({title,subtitle,titles,onToggle,more}:{title:string;subtitle:string;titles:Title[];onToggle:(t:Title)=>Promise<boolean>;more?:string}){
  const ref=useRef<HTMLDivElement>(null);if(!titles.length)return null;
  return <section className="content-row"><div className="row-header"><div><h2>{title}</h2><p>{subtitle}</p></div><div className="row-actions">{more&&<Link className="see-all" to={more}>See all<ArrowUpRight size={14}/></Link>}<button className="row-arrow" onClick={()=>ref.current?.scrollBy({left:-520,behavior:"smooth"})} aria-label={`Scroll ${title} left`}><ChevronLeft size={17}/></button><button className="row-arrow" onClick={()=>ref.current?.scrollBy({left:520,behavior:"smooth"})} aria-label={`Scroll ${title} right`}><ChevronRight size={17}/></button></div></div><div className="poster-row" ref={ref}>{titles.map((t,i)=><PosterCard key={`${t.id}-${i}`} title={t} onToggle={onToggle}/>)}</div></section>
}
function PosterCard({title,onToggle}:{title:Title;onToggle:(t:Title)=>Promise<boolean>}){
  return <article className="poster-card"><Link className="poster-art" to={`/title/${title.slug}`} style={{backgroundImage:`linear-gradient(0deg,rgba(5,7,10,.88),transparent 58%),url("${title.posterUrl}")`}} aria-label={`View ${title.name}`}><span className="poster-type">{title.kind==="movie"?<Film size={11}/>:<Tv size={11}/>} {title.kind}</span><span className="poster-info"><span>{title.name}</span><small>{title.year&&`${title.year} · `}{title.genre}</small></span><span className="poster-play"><Play size={17} fill="currentColor"/></span></Link><button className={`poster-save ${title.inWatchlist?"saved":""}`} onClick={()=>onToggle(title)} aria-label={title.inWatchlist?"Remove from My List":"Add to My List"}>{title.inWatchlist?<Check size={15}/>:<Plus size={15}/>}</button></article>
}
function Catalog({kind,titles,onToggle}:{kind:"movie"|"series"|"watchlist";titles:Title[];onToggle:(t:Title)=>Promise<boolean>}){
  const [query,setQuery]=useState(""),[genre,setGenre]=useState(""),[sort,setSort]=useState("newest"),[loading,setLoading]=useState(false),[rows,setRows]=useState<Title[]>(titles),[total,setTotal]=useState(titles.length);
  useEffect(()=>{if(kind==="watchlist"){setRows(titles);setTotal(titles.length);return}setLoading(true);const timer=setTimeout(()=>{api<{titles:Title[];total:number}>(`/api/titles?kind=${kind}&q=${encodeURIComponent(query)}&genre=${encodeURIComponent(genre)}&sort=${sort}&limit=100`).then(d=>{setRows(d.titles);setTotal(d.total)}).catch(()=>{setRows([]);setTotal(0)}).finally(()=>setLoading(false))},250);return()=>clearTimeout(timer)},[kind,query,genre,sort,titles]);
  const genres=[...new Set(titles.map(t=>t.genre))].sort();
  const toggleCatalogTitle=async(title:Title)=>{if(!await onToggle(title))return false;if(kind==="watchlist")setRows(current=>current.filter(t=>t.id!==title.id));else setRows(current=>current.map(t=>t.id===title.id?{...t,inWatchlist:!t.inWatchlist}:t));return true};
  return <main className="catalog-page"><div className="catalog-heading"><div><span className="eyebrow">{kind==="watchlist"?"YOUR COLLECTION":"THE LUMEN LIBRARY"}</span><h1>{kind==="movie"?"Movies":kind==="series"?"Series":"My List"}</h1><p>{kind==="watchlist"?"Saved for whenever you're ready":"Find a story that stays with you"}</p></div></div>
    {kind!=="watchlist"&&<div className="catalog-tools"><label className="catalog-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search this library" aria-label="Search catalog"/></label><select value={genre} onChange={e=>setGenre(e.target.value)} aria-label="Filter by genre"><option value="">All genres</option>{genres.map(g=><option key={g}>{g}</option>)}</select><select value={sort} onChange={e=>setSort(e.target.value)} aria-label="Sort titles"><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="alphabetical">Alphabetical</option><option value="year">Release year</option></select><span>{total} results</span></div>}
    {loading ? (
      <div className="poster-grid">{[1,2,3,4,5,6].map(i=><div className="skeleton-card" key={i}/>)}</div>
    ) : rows.length ? (
      <div className="poster-grid">{rows.map(t=><PosterCard key={t.id} title={t} onToggle={toggleCatalogTitle}/>)}</div>
    ) : (
      <EmptyState title={kind==="watchlist"?"Your list is waiting":"No stories found"} detail={kind==="watchlist"?"Save a title and it’ll appear here":"Try clearing filters or searching another keyword"}/>
    )}
  </main>
}

function TitleDetail({onToggle}:{user:User|null;onToggle:(t:Title)=>Promise<boolean>;onToast:(v:string)=>void}){
  const {slug}=useParams(),navigate=useNavigate(),[title,setTitle]=useState<(Title&{seasons:Season[]})|null>(null),[loading,setLoading]=useState(true),[selectedSeason,setSelectedSeason]=useState<number>(0),[episodes,setEpisodes]=useState<Episode[]>([]);
  useEffect(()=>{setLoading(true);api<{title:Title&{seasons:Season[]}}>(`/api/titles/${slug}`).then(d=>{setTitle(d.title);if(d.title.seasons?.length)setSelectedSeason(d.title.seasons[0].id)}).catch(()=>setTitle(null)).finally(()=>setLoading(false))},[slug]);
  useEffect(()=>{if(selectedSeason)api<{episodes:Episode[]}>(`/api/seasons/${selectedSeason}/episodes`).then(d=>setEpisodes(d.episodes)).catch(()=>setEpisodes([]))},[selectedSeason]);
  if(loading)return <main className="detail-page"><SkeletonHero/></main>;
  if(!title)return <NotFound/>
  return <main className="detail-page"><section className="detail-hero" style={{backgroundImage:`linear-gradient(90deg,#090b10 3%,rgba(9,11,16,.84) 43%,rgba(9,11,16,.15)),linear-gradient(0deg,#090b10 0%,transparent 50%),url("${title.backdropUrl}")`}}><div className="detail-copy"><span className="eyebrow">{title.kind==="movie"?"FEATURE FILM":"LUMEN SERIES"}</span><h1>{title.name}</h1><div className="title-meta"><span>{title.year}</span><span className="rating-badge">{title.rating}</span><span>{title.duration}</span><span className="genre-pill">{title.genre}</span></div><p>{title.description}</p><div className="hero-actions">{title.kind==="movie"&&title.hasPlayback?<button className="primary-button" onClick={()=>navigate(`/play/${title.slug}?type=movie&id=${title.id}`)}><Play size={16} fill="currentColor"/>Play</button>:title.trailerUrl?<a className="glass-button" href={title.trailerUrl} target="_blank" rel="noreferrer"><ArrowUpRight size={16}/>Trailer</a>:null}<button className="glass-button" onClick={async()=>{if(await onToggle(title))setTitle(current=>current?{...current,inWatchlist:!current.inWatchlist}:current)}}>{title.inWatchlist?<Check size={17}/>:<Plus size={17}/>}My List</button></div></div></section>
    {title.kind==="series"&&<section className="episode-section"><div className="row-header"><div><h2>Episodes</h2><p>Choose a season and start watching</p></div><select className="season-select" value={selectedSeason} onChange={e=>setSelectedSeason(Number(e.target.value))} aria-label="Choose season">{title.seasons.map(s=><option value={s.id} key={s.id}>{s.title||`Season ${s.seasonNumber}`}</option>)}</select></div>{episodes.length?<div className="episode-list">{episodes.map(ep=><button className="episode-card" key={ep.id} disabled={!ep.hasPlayback} onClick={()=>navigate(`/play/${title.slug}?episode=${ep.id}&season=${selectedSeason}`)}><div className="episode-thumb" style={{backgroundImage:`linear-gradient(0deg,#11141a,transparent),url("${ep.thumbnailUrl||title.backdropUrl}")`}}><span>{ep.hasPlayback?<Play size={14} fill="currentColor"/>:<Info size={14}/>}</span></div><div><span>{ep.episodeNumber}</span><strong>{ep.title}</strong><p>{ep.description||"Episode details coming soon."}</p></div><small>{ep.runtime}</small></button>)}</div>:<EmptyState title="No episodes published" detail="Episodes will appear when they’re published in Studio"/>}</section>}
  </main>
}

function PlayerPage(){
  const {slug}=useParams(),[search]=useState(()=>new URLSearchParams(window.location.search)),[title,setTitle]=useState<(Title&{seasons:Season[]})|null>(null),[episode,setEpisode]=useState<Episode|null>(null),[media,setMedia]=useState(""),[error,setError]=useState("");
  const videoRef=useRef<HTMLVideoElement>(null);
  useEffect(()=>{api<{title:Title&{seasons:Season[]}}>(`/api/titles/${slug}`).then(async setData=>{setTitle(setData.title);const episodeId=Number(search.get("episode"));if(episodeId){for(const season of setData.title.seasons){const d=await api<{episodes:Episode[]}>(`/api/seasons/${season.id}/episodes`);const ep=d.episodes.find(e=>e.id===episodeId);if(ep){setEpisode(ep);const playback=await api<{playbackUrl:string}>(`/api/playback/episodes/${ep.id}`);setMedia(playback.playbackUrl);break}}}else{const playback=await api<{playbackUrl:string}>(`/api/playback/title/${slug}`);setMedia(playback.playbackUrl)}}).catch(error=>setError(error instanceof Error?error.message:"Title unavailable"))},[slug]);
  useEffect(()=>{const video=videoRef.current;if(!video)return;const save=()=>{api("/api/progress",{method:"PUT",body:JSON.stringify({titleId:title?.id,episodeId:episode?.id,positionSeconds:video.currentTime,durationSeconds:video.duration||0})}).catch(()=>{})};const timer=setInterval(save,10000);video.addEventListener("pause",save);return()=>{clearInterval(timer);video.removeEventListener("pause",save)}},[title,episode]);
  return <main className="player-page"><Link className="player-back" to={`/title/${slug}`}><ArrowLeft size={17}/>Back to details</Link><div className="player-shell">{media?<video ref={videoRef} controls autoPlay className="native-player" src={media} onLoadedMetadata={async(event)=>{try{const d=await api<{titles:Record<string,unknown>[]}>("/api/progress/continue");const row=d.titles.find(r=>r.title_id===title?.id&&(episode?r.episode_id===episode.id:true));const position=Number(row?.position_seconds||0);if(position>5&&position<event.currentTarget.duration)event.currentTarget.currentTime=position}catch{/* Resume is unavailable until progress exists. */}}} onError={()=>setError("This media could not be played. Check that the URL is valid and supported.")}/>:<div className="player-placeholder"><Clapperboard size={28}/><h2>{error||"Playback is not configured"}</h2><p>{error?"Try another title or check your media URL":"This title needs a licensed playback URL in Studio."}</p></div>}</div></main>
}

function AuthModal({mode,setMode,close,setUser,onToast}:{mode:"login"|"register";setMode:(v:"login"|"register")=>void;close:()=>void;setUser:(u:User)=>void;onToast:(v:string)=>void}){
  const [name,setName]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[busy,setBusy]=useState(false);
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);try{const d=await api<{user:User}>(`/api/auth/${mode}`,{method:"POST",body:JSON.stringify({name,email,password})});setUser(d.user);close();onToast(mode==="login"?`Welcome back, ${d.user.displayName}`:"Your profile is ready")}catch(error){onToast(error instanceof Error?error.message:"Unable to continue")}finally{setBusy(false)}};
  return <div className="modal-backdrop auth-backdrop" onMouseDown={e=>e.target===e.currentTarget&&close()}>
    <div className="auth-modal" role="dialog" aria-modal="true">
      <button className="modal-close" onClick={close} aria-label="Close"><X size={19}/></button>
      <div className="auth-logo"><span className="brand-mark"><span/></span></div>
      <span className="eyebrow">{mode==="login"?"WELCOME BACK":"MAKE YOURSELF AT HOME"}</span>
      <h2>{mode==="login"?"Stories missed you":"A better kind of watchlist"}</h2>
      <form onSubmit={submit}>
        {mode==="register"&&<label>Your name<input value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={50}/></label>}
        <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
        <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} maxLength={72}/></label>
        <button className="primary-button auth-submit" disabled={busy}>{busy?"One moment":mode==="login"?"Sign in":"Create account"}<ArrowRight size={16}/></button>
      </form>
      <div className="auth-switch">{mode==="login"?"New to Lumen?":"Already have an account?"}<button onClick={()=>setMode(mode==="login"?"register":"login")}>{mode==="login"?"Create an account":"Sign in"}</button></div>
    </div>
  </div>
}
function AuthPage({mode,setUser,onToast}:{mode:"login"|"register";setUser:(u:User)=>void;onToast:(v:string)=>void}){
  const [name,setName]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[busy,setBusy]=useState(false),[reset,setReset]=useState(false),navigate=useNavigate();
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);try{const d=await api<{user:User}>(`/api/auth/${mode}`,{method:"POST",body:JSON.stringify({name,email,password})});setUser(d.user);navigate("/") }catch(error){onToast(error instanceof Error?error.message:"Unable to continue")}finally{setBusy(false)}};
  if(reset)return <main className="auth-page"><ResetPassword onDone={()=>setReset(false)} onToast={onToast}/></main>
  return <main className="auth-page">
    <div className="auth-modal auth-page-card">
      <span className="eyebrow">{mode==="login"?"WELCOME BACK":"MAKE YOURSELF AT HOME"}</span>
      <h2>{mode==="login"?"Stories missed you":"Create your profile"}</h2>
      <form onSubmit={submit}>
        {mode==="register"&&<label>Your name<input value={name} onChange={e=>setName(e.target.value)} required minLength={2}/></label>}
        <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
        <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8}/></label>
        <button className="primary-button auth-submit" disabled={busy}>{busy?"One moment":"Continue"}<ArrowRight size={16}/></button>
      </form>
      {mode==="login"&&<button className="text-button" onClick={()=>setReset(true)}>Forgot password?</button>}
      <Link className="auth-switch" to={mode==="login"?"/register":"/login"}>{mode==="login"?"Create an account":"Sign in"}</Link>
    </div>
  </main>
}
function ResetPassword({onDone,onToast}:{onDone:()=>void;onToast:(v:string)=>void}){
  const [email,setEmail]=useState(""),[requested,setRequested]=useState(false),[busy,setBusy]=useState(false);
  const request=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);try{const d=await api<{message:string}>("/api/auth/password-reset/request",{method:"POST",body:JSON.stringify({email})});setRequested(true);onToast(d.message)}catch(error){onToast(error instanceof Error?error.message:"Unable to request reset")}finally{setBusy(false)}};
  return <div className="auth-modal auth-page-card"><span className="eyebrow">PASSWORD RESET</span><h2>{requested?"Reset delivery unavailable":"Reset your password"}</h2>{requested?<p className="reset-notice">This prototype has no email provider configured. No reset email was sent; use account password settings while signed in.</p>:<form onSubmit={request}><label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><button className="primary-button auth-submit" disabled={busy}>{busy?"Checking...":"Request reset"}</button></form>}<button className="text-button" onClick={onDone}>Back to sign in</button></div>
}

function Account({user,setUser,onToast,onSignOut}:{user:User;setUser:(u:User)=>void;onToast:(v:string)=>void;onSignOut:()=>void}){
  const [displayName,setDisplayName]=useState(user.displayName),[avatar,setAvatar]=useState(user.avatar),[email,setEmail]=useState(user.email),[currentPassword,setCurrentPassword]=useState(""),[newPassword,setNewPassword]=useState("");
  const saveProfile=async(e:React.FormEvent)=>{e.preventDefault();try{const d=await api<{user:User}>("/api/account/profile",{method:"PATCH",body:JSON.stringify({displayName,avatar})});setUser(d.user);onToast("Profile updated")}catch(error){onToast(error instanceof Error?error.message:"Unable to update profile")}};
  const saveEmail=async(e:React.FormEvent)=>{e.preventDefault();try{const d=await api<{user:User}>("/api/account/email",{method:"PATCH",body:JSON.stringify({email})});setUser(d.user);onToast("Email updated")}catch(error){onToast(error instanceof Error?error.message:"Unable to update email")}};
  const savePassword=async(e:React.FormEvent)=>{e.preventDefault();try{await api("/api/account/password",{method:"PATCH",body:JSON.stringify({currentPassword,newPassword})});setCurrentPassword("");setNewPassword("");onToast("Password updated")}catch(error){onToast(error instanceof Error?error.message:"Unable to update password")}};
  const deleteAccount=async()=>{if(!confirm("Delete your Lumen account and all private data?"))return;await api("/api/account",{method:"DELETE"});onSignOut()};
  return <main className="account-page"><div className="account-heading"><span className="eyebrow">YOUR ACCOUNT</span><h1>Account settings</h1></div><div className="account-grid"><section className="settings-card"><h2>Profile</h2><form onSubmit={saveProfile}><label>Display name<input value={displayName} onChange={e=>setDisplayName(e.target.value)} required minLength={2}/></label>  <fieldset><legend>Avatar</legend><div className="avatar-options">{["spark","moon","wave","sun"].map(a=><button type="button" key={a} className={avatar===a?"avatar-choice selected":"avatar-choice"} onClick={()=>setAvatar(a)} aria-label={`Use ${a} avatar`}><span>{a==="spark"?"L":a==="moon"?"M":a==="wave"?"W":"S"}</span></button>)}</div></fieldset><button className="primary-button">Save profile</button></form></section><section className="settings-card"><h2>Email</h2><form onSubmit={saveEmail}><label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><button className="primary-button">Update email</button></form></section><section className="settings-card"><h2>Password</h2><form onSubmit={savePassword}><label>Current password<input type="password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} required/></label><label>New password<input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} required minLength={8}/></label><button className="primary-button">Update password</button></form></section><section className="settings-card danger-card"><h2>Delete account</h2><p>Permanently remove your account, list, and playback history.</p><button className="danger-button" onClick={deleteAccount}><Trash2 size={15}/>Delete account</button></section></div><button className="signout-button" onClick={onSignOut}><LogOut size={16}/>Sign out</button></main>
}

function Studio({onToast,onUpdated}:{onToast:(v:string)=>void;onUpdated:()=>Promise<void>}){
  const [titles,setTitles]=useState<Title[]>([]),[counts,setCounts]=useState<Record<string,number>>({}),[members,setMembers]=useState<Record<string,unknown>[]>([]),[tab,setTab]=useState<"library"|"members"|"series">("library"),[filter,setFilter]=useState(""),[formOpen,setFormOpen]=useState(false),[editing,setEditing]=useState<Title|null>(null);
  const empty:Title={id:0,slug:"",name:"",kind:"movie",year:new Date().getFullYear(),genre:"",rating:"PG-13",duration:"",description:"",posterUrl:"",backdropUrl:"",trailerUrl:"",videoUrl:"",featured:false,status:"published"};
  const [form,setForm]=useState<Title>(empty);
  const load=async()=>{try{const [td,sm,mb]=await Promise.all([api<{titles:Title[]}>("/api/admin/titles"),api<{counts:Record<string,number>}>("/api/admin/summary"),api<{members:Record<string,unknown>[]}>(`/api/admin/members?q=${encodeURIComponent(filter)}`)]);setTitles(td.titles);setCounts(sm.counts);setMembers(mb.members)}catch(error){onToast(error instanceof Error?error.message:"Could not load Studio")}};
  useEffect(()=>{void load()},[]);
  useEffect(()=>{const timer=setTimeout(()=>{if(tab==="members")void load()},300);return()=>clearTimeout(timer)},[filter]);
  const open=(title?:Title)=>{setEditing(title??null);setForm(title?{...title}:empty);setFormOpen(true)};
  const submit=async(e:React.FormEvent)=>{e.preventDefault();try{await api(`/api/admin/titles${editing?`/${editing.id}`:""}`,{method:editing?"PUT":"POST",body:JSON.stringify(form)});setFormOpen(false);await Promise.all([load(),onUpdated()]);onToast(editing?"Title updated":"Title published")}catch(error){onToast(error instanceof Error?error.message:"Unable to save title")}};
  const remove=async(title:Title)=>{if(!confirm(`Delete "${title.name}"?`))return;try{await api(`/api/admin/titles/${title.id}`,{method:"DELETE"});await Promise.all([load(),onUpdated()]);onToast("Title deleted")}catch(error){onToast(error instanceof Error?error.message:"Unable to delete title")}};
  const filtered=titles.filter(t=>`${t.name} ${t.genre} ${t.kind}`.toLowerCase().includes(filter.toLowerCase()));
  return <main className="studio"><div className="studio-heading"><div><span className="eyebrow"><Shield size={13}/>LUMEN STUDIO</span><h1>Good stories start here.</h1><p>Manage the complete Lumen library.</p></div><button className="primary-button" onClick={()=>open()}><Plus size={17}/>Add a title</button></div>
    <div className="stat-grid">{[
      ["Total titles",counts.titles],["Movies",counts.movies],["Series",counts.series],["Seasons",counts.seasons],["Episodes",counts.episodes],["Members",counts.members],["Published",counts.published],["Drafts",counts.drafts]
    ].map(([label,value])=><div className="stat-card" key={String(label)}><span>{label}</span><strong>{Number(value||0).toLocaleString()}</strong></div>)}</div>
    <div className="studio-tabs"><button className={tab==="library"?"active":""} onClick={()=>setTab("library")}>Library</button><button className={tab==="members"?"active":""} onClick={()=>setTab("members")}>Members</button><button className={tab==="series"?"active":""} onClick={()=>setTab("series")}>Series structure</button></div>
    {tab==="library"&&<section className="library-panel"><div className="library-toolbar"><label className="table-search"><Search size={16}/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Find a title"/></label><span>{filtered.length} titles</span></div><div className="table-wrap"><table><thead><tr><th>Title</th><th>Type</th><th>Year</th><th>Genre</th><th>Status</th><th/></tr></thead><tbody>{filtered.map(t=><tr key={t.id}><td><div className="table-title"><img src={t.posterUrl} alt=""/><span><strong>{t.name}</strong><small>{t.duration}</small></span></div></td><td>{t.kind}</td><td>{t.year}</td><td>{t.genre}</td><td><span className={t.status==="published"?"published":"draft-status"}>{t.status}</span></td><td><div className="row-menu"><button onClick={()=>open(t)} aria-label={`Edit ${t.name}`}><Settings size={15}/></button>{t.kind==="series"&&<button onClick={()=>setTab("series")} aria-label={`Manage seasons for ${t.name}`}><Clapperboard size={15}/></button>}<button onClick={()=>remove(t)} aria-label={`Delete ${t.name}`}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div></section>}
    {tab==="members"&&<section className="library-panel"><div className="library-toolbar"><label className="table-search"><Search size={16}/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Search members"/></label></div><div className="table-wrap"><table><thead><tr><th>Member</th><th>Email</th><th>Registered</th><th>Status</th><th/></tr></thead><tbody>{members.map((m)=><tr key={String(m.id)}><td>{String(m.displayName||m.name)}</td><td>{String(m.email)}</td><td>{String(m.createdAt).slice(0,10)}</td><td><span className={m.disabled?"draft-status":"published"}>{m.disabled?"Disabled":"Active"}</span></td><td><button className="outline-button" onClick={async()=>{await api(`/api/admin/members/${m.id}`,{method:"PATCH",body:JSON.stringify({disabled:!m.disabled})});await load();onToast(m.disabled?"Member re-enabled":"Member disabled")}}>{m.disabled?"Enable":"Disable"}</button></td></tr>)}</tbody></table></div></section>}
    {tab==="series"&&<SeriesManager series={titles.filter(t=>t.kind==="series")} onToast={onToast}/>}
    {formOpen&&<TitleForm title={form} editing={Boolean(editing)} busy={false} setTitle={setForm} close={()=>setFormOpen(false)} submit={submit}/>}
  </main>
}
function TitleForm({title,editing,busy,setTitle,close,submit}:{title:Title;editing:boolean;busy:boolean;setTitle:(v:Title)=>void;close:()=>void;submit:(e:React.FormEvent)=>void}){
  const update=(key:keyof Title,value:string|number|boolean)=>setTitle({...title,[key]:value});
  return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&close()}><div className="title-form-modal"><div className="form-modal-head"><div><span className="eyebrow">CONTENT STUDIO</span><h2>{editing?"Edit title":"Add to the library"}</h2></div><button className="modal-close form-close" onClick={close}><X size={19}/></button></div><form onSubmit={submit}><div className="form-grid"><label className="form-wide">Title<input value={title.name} onChange={e=>update("name",e.target.value)} required maxLength={100}/></label><label>Type<select value={title.kind} onChange={e=>update("kind",e.target.value)}><option value="movie">Movie</option><option value="series">Series</option></select></label><label>Release year<input type="number" value={title.year} onChange={e=>update("year",Number(e.target.value))} required/></label><label>Genre<input value={title.genre} onChange={e=>update("genre",e.target.value)} required/></label><label>Rating<select value={title.rating} onChange={e=>update("rating",e.target.value)}>{["G","PG","PG-13","R","TV-Y","TV-PG","TV-14","TV-MA"].map(r=><option key={r}>{r}</option>)}</select></label><label>Runtime<input value={title.duration} onChange={e=>update("duration",e.target.value)} required/></label><label className="form-wide">Description<textarea value={title.description} onChange={e=>update("description",e.target.value)} rows={3} required maxLength={1200}/></label><label className="form-wide">Poster URL<input value={title.posterUrl} onChange={e=>update("posterUrl",e.target.value)} required/></label><label className="form-wide">Backdrop URL<input value={title.backdropUrl} onChange={e=>update("backdropUrl",e.target.value)} required/></label><label className="form-wide">Trailer URL<input value={title.trailerUrl} onChange={e=>update("trailerUrl",e.target.value)} placeholder="https://..."/></label><label className="form-wide">Playback URL<input value={title.videoUrl} onChange={e=>update("videoUrl",e.target.value)} placeholder="Licensed video URL"/></label><label>Status<select value={title.status} onChange={e=>update("status",e.target.value)}><option value="published">Published</option><option value="draft">Draft</option></select></label><label className="featured-check"><input type="checkbox" checked={title.featured} onChange={e=>update("featured",e.target.checked)}/><span><strong>Featured title</strong><small>Include in homepage rotation.</small></span></label></div><div className="form-footer"><span><Shield size={14}/>Only distribute licensed content.</span><button className="primary-button" disabled={busy}>{editing?"Save changes":"Publish title"}<ArrowRight size={16}/></button></div></form></div></div>
}
function SeriesManager({series,onToast}:{series:Title[];onToast:(v:string)=>void}){
  const [selected,setSelected]=useState<number>(0),[seasons,setSeasons]=useState<Season[]>([]),[season,setSeason]=useState<number>(0),[episodes,setEpisodes]=useState<Episode[]>([]);
  useEffect(()=>{if(!selected&&series[0])setSelected(series[0].id)},[series]);
  useEffect(()=>{if(selected)api<{seasons:Season[]}>(`/api/admin/titles/${selected}/seasons`).then(d=>setSeasons(d.seasons)).catch(()=>setSeasons([]))},[selected]);
  useEffect(()=>{if(season)api<{episodes:Episode[]}>(`/api/admin/seasons/${season}/episodes`).then(d=>setEpisodes(d.episodes)).catch(()=>setEpisodes([]))},[season]);
  const addSeason=async()=>{if(!selected)return;const number=seasons.length+1;try{await api(`/api/admin/titles/${selected}/seasons`,{method:"POST",body:JSON.stringify({seasonNumber:number,title:`Season ${number}`,description:"",artworkUrl:"",releaseYear:new Date().getFullYear()})});onToast("Season created");const d=await api<{seasons:Season[]}>(`/api/admin/titles/${selected}/seasons`);setSeasons(d.seasons)}catch(error){onToast(error instanceof Error?error.message:"Unable to create season")}};
  const addEpisode=async()=>{if(!season)return;const number=episodes.length+1;try{await api(`/api/admin/seasons/${season}/episodes`,{method:"POST",body:JSON.stringify({episodeNumber:number,title:`Episode ${number}`,description:"",runtime:"",thumbnailUrl:"",playbackUrl:"",status:"published",releaseDate:""})});onToast("Episode created");const d=await api<{episodes:Episode[]}>(`/api/admin/seasons/${season}/episodes`);setEpisodes(d.episodes)}catch(error){onToast(error instanceof Error?error.message:"Unable to create episode")}};
  return <section className="library-panel series-manager"><div className="library-heading"><div><h2>Seasons and episodes</h2><p>Manage relational series structure.</p></div></div><div className="series-controls"><label>Series<select value={selected} onChange={e=>setSelected(Number(e.target.value))}>{series.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}</select></label><label>Season<select value={season} onChange={e=>setSeason(Number(e.target.value))}><option value={0}>Select season</option>{seasons.map(s=><option value={s.id} key={s.id}>{s.title||`Season ${s.seasonNumber}`}</option>)}</select></label><button className="outline-button" onClick={addSeason} disabled={!selected}><Plus size={15}/>Season</button><button className="outline-button" onClick={addEpisode} disabled={!season}><Plus size={15}/>Episode</button></div>{season?<div className="episode-table">{episodes.map(ep=><div className="episode-row" key={ep.id}><strong>{ep.episodeNumber}. {ep.title}</strong><span>{ep.runtime||"Runtime unset"}</span><span className={ep.status==="published"?"published":"draft-status"}>{ep.status}</span><button onClick={async()=>{if(confirm(`Delete episode "${ep.title}"?`)){await api(`/api/admin/episodes/${ep.id}`,{method:"DELETE"});setEpisodes(v=>v.filter(x=>x.id!==ep.id));onToast("Episode deleted")}}} aria-label={`Delete ${ep.title}`}><Trash2 size={14}/></button></div>)}{!episodes.length&&<EmptyState title="No episodes" detail="Create the first episode for this season"/>}</div>:<EmptyState title="Choose a season" detail="Select or create a season to manage episodes"/>}</section>
}

function SkeletonHero(){return <div className="skeleton-hero"/>}
function EmptyState({title,detail}:{title:string;detail:string}){return <div className="empty-state"><span className="empty-mark"><Bookmark size={21}/></span><h2>{title}</h2><p>{detail}</p></div>}
function NotFound(){return <main className="not-found"><span className="eyebrow">404 · LOST STORY</span><h1>This scene isn’t here.</h1><p>The title or page may have moved.</p><Link className="primary-button" to="/">Return home<ArrowRight size={16}/></Link></main>}
function Footer(){return <footer className="footer"><Link className="footer-brand" to="/"><span className="brand-mark"><span/></span><span>lumen</span></Link><span>Stories worth staying up for.</span><div>© 2026 Lumen</div></footer>}
