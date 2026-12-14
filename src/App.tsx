import { useEffect, useRef, useState } from "react";
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, Clapperboard, CreditCard, Crown, Film, Info, LogOut, Menu, Play, Plus, Search, Settings, Shield, Trash2, Tv, UserRound, X } from "lucide-react";
import AdminDashboard from "./AdminDashboard";

type User={id:number;name:string;email:string;role:"member"|"admin";displayName:string;avatar:string;disabled:number};
type Title={id:number;slug:string;name:string;kind:"movie"|"series";year:number;genre:string;rating:string;duration:string;description:string;posterUrl:string;backdropUrl:string;trailerUrl:string;videoUrl:string;hasPlayback?:boolean;featured:boolean;status:"draft"|"published";inWatchlist?:boolean;createdAt?:string;episodeId?:number;progressSeconds?:number;durationSeconds?:number;sourceProvider?:string;sourceUrl?:string;licenseName?:string;licenseUrl?:string;attribution?:string;castCrew?:string;rightsVerified?:number;playbackVerified?:number};
type Season={id:number;seasonNumber:number;title:string;description:string;artworkUrl:string;releaseYear:number|null};
type Episode={id:number;episodeNumber:number;title:string;description:string;runtime:string;thumbnailUrl:string;playbackUrl?:string;hasPlayback:boolean;status:"draft"|"published";releaseDate:string|null;sourceProvider?:string;sourceUrl?:string;licenseName?:string;licenseUrl?:string;attribution?:string;rightsVerified?:number;playbackVerified?:number};
type Discovery={featured:Title[];recent:Title[];movies:Title[];series:Title[];genres:string[];recentlyWatched:Title[];continueWatching:(Title&{episodeId?:number;progressSeconds?:number;durationSeconds?:number})[];recommended:Title[]};
type Playback={playbackUrl:string;playbackType:"file"|"hls"|"youtube";videoId:string;sourceProvider:string;sourceUrl:string;licenseName:string;licenseUrl:string;attribution:string};
type ProviderCandidate={provider:"archive"|"commons";sourceId:string;title:string;description:string;year:number|null;duration:string;genre:string;posterUrl:string;sourceUrl:string;playbackUrl:string;playbackType:"file"|"hls";licenseName:string;licenseUrl:string;attribution:string;eligible:boolean};
type ProviderSearchResponse={results:ProviderCandidate[];page:number;total:number|null;hasMore:boolean;skipped:number;warnings:string[];cached:boolean};
type RecentImport={id:number;kind:"movie"|"episode";name:string;sourceProvider:string;sourceId:string;sourceUrl:string;playbackUrl:string;playbackType:string;videoId:string;licenseName:string;licenseUrl:string;attribution:string;rightsVerified:number;playbackVerified:number;status:string;createdAt:string};
type YoutubePlayer={getCurrentTime:()=>number;getDuration:()=>number;seekTo:(seconds:number,allowSeekAhead:boolean)=>void;destroy:()=>void};
type YoutubeEvent={target:YoutubePlayer;data:number};
declare global {
  interface Window {
    YT?:{Player:new(element:HTMLElement,options:{videoId:string;playerVars:Record<string,number|string>;events:{onReady:(event:YoutubeEvent)=>void;onStateChange:(event:YoutubeEvent)=>void;onError:(event:{data:number})=>void}})=>YoutubePlayer;PlayerState:{PLAYING:number;PAUSED:number;ENDED:number}};
    onYouTubeIframeAPIReady?:()=>void;
  }
}
let youtubeApiPromise:Promise<void>|undefined;
function loadYouTubeApi():Promise<void>{
  if(window.YT?.Player)return Promise.resolve();
  if(!youtubeApiPromise)youtubeApiPromise=new Promise((resolve,reject)=>{
    const script=document.createElement("script");script.src="https://www.youtube.com/iframe_api";script.async=true;
    window.onYouTubeIframeAPIReady=()=>resolve();
    script.onerror=()=>{youtubeApiPromise=undefined;reject(new Error("YouTube player could not load."))};
    document.head.appendChild(script);
  });
  return youtubeApiPromise;
}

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
  useEffect(()=>{void loadTitles().catch(error=>setToast(error instanceof Error?error.message:"Unable to load the catalog"))},[user]);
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
      <Route path="/account/*" element={user?<Account user={user} setUser={setUser} onToast={setToast} onSignOut={signOut}/>:<Navigate to="/login"/>}/>
      <Route path="/login" element={<AuthPage mode="login" setUser={setUser} onToast={setToast}/>}/>
      <Route path="/register" element={<AuthPage mode="register" setUser={setUser} onToast={setToast}/>}/>
      <Route path="/title/:slug/episode/:episodeId" element={<EpisodeDetail onToggle={toggleList}/>}/>
      <Route path="/title/:slug" element={<TitleDetail user={user} onToggle={toggleList} onToast={setToast}/>}/>
      <Route path="/play/:slug" element={user?<PlayerPage/>:<Navigate to="/login"/>}/>
      <Route path="/admin" element={user?.role==="admin"?<AdminDashboard currentUserId={user.id} onToast={setToast}/>:<Navigate to="/"/>}/>
      <Route path="/studio/*" element={user?.role==="admin"?<Studio onToast={setToast} onUpdated={loadTitles}/>:<Navigate to="/"/>}/>
      <Route path="*" element={<NotFound/>}/>
    </Routes>
    {authOpen&&<AuthModal mode={authMode} setMode={setAuthMode} close={()=>setAuthOpen(false)} setUser={setUser} onToast={setToast}/>}
    {toast&&<div className="toast"><span className="toast-check"><Check size={14}/></span>{toast}</div>}
  </div>
}

function Header({user,onAuth,onSignOut,mobile,setMobile}:{user:User|null;onAuth:()=>void;onSignOut:()=>void;mobile:boolean;setMobile:(v:boolean)=>void}){
  const [search,setSearch]=useState(""),[profileOpen,setProfileOpen]=useState(false),navigate=useNavigate(),location=useLocation();
  useEffect(()=>{setMobile(false);setProfileOpen(false)},[location.pathname]);
  const submit=(e:React.FormEvent)=>{e.preventDefault();navigate(search.trim()?"/?q="+encodeURIComponent(search.trim()):"/");setMobile(false)};
  return <header className="topbar">
    <Link className="brand" to="/" aria-label="Lumen home"><span className="brand-mark"><span/></span><span className="brand-word">lumen</span></Link>
    <nav id="primary-navigation" className={"main-nav "+(mobile?"mobile-open":"")} aria-label="Main navigation">
      <NavLink className={({isActive})=>isActive?"nav-link selected":"nav-link"} to="/" end onClick={()=>setMobile(false)}>Home</NavLink>
      <NavLink className={({isActive})=>isActive?"nav-link selected":"nav-link"} to="/movies" onClick={()=>setMobile(false)}>Movies</NavLink>
      <NavLink className={({isActive})=>isActive?"nav-link selected":"nav-link"} to="/series" onClick={()=>setMobile(false)}>Series</NavLink>
      <NavLink className={({isActive})=>isActive?"nav-link selected":"nav-link"} to="/list" onClick={()=>setMobile(false)}>My List</NavLink>
      {user?.role==="admin"&&<NavLink className={({isActive})=>isActive?"nav-link selected admin-link":"nav-link admin-link"} to="/admin" onClick={()=>setMobile(false)}><Shield size={14}/>Admin</NavLink>}
      {user?.role==="admin"&&<NavLink className={({isActive})=>isActive?"nav-link selected admin-link":"nav-link admin-link"} to="/studio" onClick={()=>setMobile(false)}><Film size={14}/>Studio</NavLink>}
      {user&&<NavLink className={({isActive})=>isActive?"nav-link selected mobile-account-link":"nav-link mobile-account-link"} to="/account" onClick={()=>setMobile(false)}><Settings size={14}/>Account settings</NavLink>}
    </nav>
    <div className="top-actions">
      <form className="search-box" onSubmit={submit}><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Titles, genres..." aria-label="Search titles"/>{search&&<button type="button" className="icon-button clear-search" onClick={()=>setSearch("")} aria-label="Clear search"><X size={14}/></button>}</form>
      {user?<div className="profile-menu-wrap">
        <button className="profile-button" type="button" aria-label="Open account menu" aria-expanded={profileOpen} onClick={()=>setProfileOpen(v=>!v)}><span className="avatar">{user.avatar==="spark"?"L":user.displayName.charAt(0).toUpperCase()}</span><ChevronDown size={14}/></button>
        {profileOpen&&<div className="profile-dropdown"><div className="profile-dropdown-user"><strong>{user.displayName}</strong><span>{user.email}</span></div><Link className="profile-dropdown-link" to="/account/overview" onClick={()=>setProfileOpen(false)}><Settings size={15}/>Account settings</Link><button type="button" onClick={()=>{setProfileOpen(false);onSignOut()}}><LogOut size={15}/>Sign out</button></div>}
      </div>:<button className="sign-in" onClick={onAuth}>Sign in</button>}
      <button className="mobile-toggle icon-button" type="button" onClick={()=>setMobile(!mobile)} aria-label={mobile?"Close navigation menu":"Open navigation menu"} aria-expanded={mobile} aria-controls="primary-navigation">{mobile?<X size={20}/>:<Menu size={20}/>}</button>
    </div>
  </header>
}
function Home({titles,user,onToggle}:{titles:Title[];user:User|null;onToggle:(t:Title)=>Promise<boolean>;onPlay:(t:Title)=>void}){
  const location=useLocation(),params=new URLSearchParams(location.search),rawQuery=params.get("q")?.trim()??"",query=rawQuery.toLowerCase();
  const [featuredIndex,setFeaturedIndex]=useState(0),[discovery,setDiscovery]=useState<Discovery>({featured:[],recent:[],movies:[],series:[],genres:[],recentlyWatched:[],continueWatching:[],recommended:[]});
  const [searchResults,setSearchResults]=useState<Title[]>([]),[searchPage,setSearchPage]=useState({page:1,pages:1,total:0}),[searchLoading,setSearchLoading]=useState(false),[searchError,setSearchError]=useState(""),[loadingMore,setLoadingMore]=useState(false);
  useEffect(()=>{api<Discovery>("/api/discovery").then(setDiscovery).catch(()=>setDiscovery({featured:[],recent:[],movies:[],series:[],genres:[],recentlyWatched:[],continueWatching:[],recommended:[]}))},[user,titles]);
  useEffect(()=>{
    if(!rawQuery){setSearchResults([]);setSearchError("");setSearchPage({page:1,pages:1,total:0});return}
    let active=true;const timer=window.setTimeout(()=>{
      setSearchLoading(true);setSearchError("");
      api<{titles:Title[];page:number;pages:number;total:number}>(`/api/titles?q=${encodeURIComponent(rawQuery)}&page=1&limit=24`)
        .then(data=>{if(active){setSearchResults(data.titles);setSearchPage({page:data.page,pages:data.pages,total:data.total})}})
        .catch(error=>{if(active){setSearchResults([]);setSearchError(error instanceof Error?error.message:"Search is temporarily unavailable")}})
        .finally(()=>{if(active)setSearchLoading(false)});
    },180);
    return()=>{active=false;window.clearTimeout(timer)};
  },[rawQuery]);
  const loadMoreSearch=async()=>{
    setLoadingMore(true);
    try{const next=searchPage.page+1,data=await api<{titles:Title[];page:number;pages:number;total:number}>(`/api/titles?q=${encodeURIComponent(rawQuery)}&page=${next}&limit=24`);setSearchResults(rows=>[...rows,...data.titles]);setSearchPage({page:data.page,pages:data.pages,total:data.total})}
    catch(error){setSearchError(error instanceof Error?error.message:"Search is temporarily unavailable")}
    finally{setLoadingMore(false)}
  };
  const current=(items:Title[])=>items.map(item=>({...item,...titles.find(title=>title.id===item.id)}));
  const feature=discovery.featured.length?discovery.featured:titles.filter(t=>t.featured);const hero=feature[featuredIndex%Math.max(feature.length,1)]??titles[0];
  if(!titles.length)return <main className="catalog-page"><SkeletonHero/><EmptyState title="The library is getting ready" detail="Add your first title in Studio."/></main>
  if(query)return <main className="catalog-page"><div className="catalog-heading"><div><span className="eyebrow">DISCOVER</span><h1>Search results</h1><p>{searchPage.total} title{searchPage.total===1?"":"s"} for "{rawQuery}"</p></div></div>{searchError?<p className="provider-error" role="alert">{searchError}</p>:searchLoading?<div className="poster-grid">{[1,2,3,4,5,6].map(i=><div className="skeleton-card" key={i}/>)}</div>:searchResults.length?<><div className="poster-grid">{searchResults.map(t=><PosterCard key={t.id} title={t} onToggle={onToggle}/>)}</div>{searchPage.page<searchPage.pages&&<button className="outline-button load-more" onClick={()=>void loadMoreSearch()} disabled={loadingMore}>{loadingMore?"Loading...":"Load more titles"}</button>}</>:<EmptyState title="No titles found" detail="Try another title, genre, or keyword"/>}</main>
  return <>
    {hero&&<Hero title={hero} onToggle={onToggle} onPrevious={()=>setFeaturedIndex(v=>v<=0?feature.length-1:v-1)} onNext={()=>setFeaturedIndex(v=>(v+1)%feature.length)} index={feature.length>1?featuredIndex%feature.length:-1}/>}
    <main className="home-content">
      <ContentRow title="Continue Watching" subtitle="Pick up where you left off" titles={current(discovery.continueWatching)} onToggle={onToggle}/>
      <ContentRow title="Trending Movies" subtitle="Popular with Lumen members" titles={current(discovery.movies.filter(t=>t.kind==="movie"))} onToggle={onToggle} more="/movies"/>
      <ContentRow title="Popular TV Series" subtitle="Popular with Lumen viewers" titles={current(discovery.series)} onToggle={onToggle} more="/series"/>
      <ContentRow title="Recently Added" subtitle="Newly verified titles in the Lumen library" titles={current(discovery.recent)} onToggle={onToggle}/>
      {discovery.recommended.length>0&&<ContentRow title="Recommended for You" subtitle="Picked from your interests and viewing" titles={current(discovery.recommended)} onToggle={onToggle}/>}
      {discovery.recentlyWatched.length>0&&<ContentRow title="Recently Watched" subtitle="Your latest viewing activity" titles={current(discovery.recentlyWatched)} onToggle={onToggle}/>}
      {user&&<ContentRow title="My List" subtitle="Saved for whenever you're ready" titles={titles.filter(t=>t.inWatchlist)} onToggle={onToggle} more="/list"/>}
      {discovery.genres.map(genre=><ContentRow key={genre} title={genre} subtitle={`Licensed ${genre.toLowerCase()} titles`} titles={titles.filter(t=>t.genre===genre)} onToggle={onToggle}/>)}
    </main><Footer/>
  </>
}
function Hero({title,onToggle,onPrevious,onNext,index}:{title:Title;onToggle:(t:Title)=>Promise<boolean>;onPrevious:()=>void;onNext:()=>void;index:number}){
  const navigate=useNavigate();
  return <section className="hero" style={{backgroundImage:`linear-gradient(90deg,#090b10 1%,rgba(9,11,16,.91) 27%,rgba(9,11,16,.35) 61%,rgba(9,11,16,.08) 100%),linear-gradient(0deg,#090b10 0%,transparent 42%),url("${title.backdropUrl}")`}}>
    <div className="hero-content"><div className="hero-kicker"><span className="lumen-dot"/>FEATURED TITLE<span className="kicker-line"/></div><h1>{title.name}</h1><p className="hero-description">{title.description}</p><div className="title-meta"><span>{title.year}</span><span className="rating-badge">{title.rating}</span><span>{title.duration}</span><span className="genre-pill">{title.genre}</span></div><div className="hero-actions">{title.kind==="movie"&&title.hasPlayback?<button className="primary-button" onClick={()=>navigate(`/play/${title.slug}?type=movie&id=${title.id}`)}><Play size={16} fill="currentColor"/>Watch now</button>:<button className="primary-button" onClick={()=>navigate(`/title/${title.slug}`)}><Info size={16}/>Explore series</button>}<button className="glass-button" onClick={()=>navigate(`/title/${title.slug}`)}><Info size={16}/>More info</button><button className="circle-button" onClick={()=>onToggle(title)} aria-label={title.inWatchlist?"Remove from My List":"Add to My List"}>{title.inWatchlist?<Check size={19}/>:<Plus size={19}/>}</button></div></div>
    {index!==-1&&<div className="carousel-controls"><button onClick={onPrevious} aria-label="Previous featured title"><ChevronLeft size={18}/></button><span>{String(index+1).padStart(2,"0")}</span><button onClick={onNext} aria-label="Next featured title"><ChevronRight size={18}/></button></div>}
  </section>
}
function ContentRow({title,subtitle,titles,onToggle,more}:{title:string;subtitle:string;titles:Title[];onToggle:(t:Title)=>Promise<boolean>;more?:string}){
  const ref=useRef<HTMLDivElement>(null);if(!titles.length)return null;
  return <section className="content-row"><div className="row-header"><div><h2>{title}</h2><p>{subtitle}</p></div><div className="row-actions">{more&&<Link className="see-all" to={more}>See all<ArrowUpRight size={14}/></Link>}<button className="row-arrow" onClick={()=>ref.current?.scrollBy({left:-520,behavior:"smooth"})} aria-label={`Scroll ${title} left`}><ChevronLeft size={17}/></button><button className="row-arrow" onClick={()=>ref.current?.scrollBy({left:520,behavior:"smooth"})} aria-label={`Scroll ${title} right`}><ChevronRight size={17}/></button></div></div><div className="poster-row" ref={ref}>{titles.map((t,i)=><PosterCard key={`${t.id}-${i}`} title={t} onToggle={onToggle}/>)}</div></section>
}
function PosterCard({title,onToggle}:{title:Title;onToggle:(t:Title)=>Promise<boolean>}){
  const playUrl=title.episodeId?`/play/${title.slug}?episode=${title.episodeId}`:title.kind==="movie"&&title.hasPlayback?`/play/${title.slug}?type=movie&id=${title.id}`:"";
  return <article className="poster-card"><Link className="poster-art" to={`/title/${title.slug}`} style={{backgroundImage:`linear-gradient(0deg,rgba(5,7,10,.88),transparent 58%),url("${title.posterUrl}")`}} aria-label={`View ${title.name}`}><span className="poster-type">{title.kind==="movie"?<Film size={11}/>:<Tv size={11}/>} {title.kind}</span><span className="poster-info"><span>{title.name}</span><small>{title.year&&`${title.year} · `}{title.genre}</small></span><span className="poster-play"><Play size={17} fill="currentColor"/></span></Link>{playUrl&&<Link className="poster-resume" to={playUrl}><Play size={12} fill="currentColor"/>{title.episodeId?"Resume":"Play"}</Link>}<button className={`poster-save ${title.inWatchlist?"saved":""}`} onClick={()=>onToggle(title)} aria-label={title.inWatchlist?"Remove from My List":"Add to My List"}>{title.inWatchlist?<Check size={15}/>:<Plus size={15}/>}</button></article>
}
function Catalog({kind,titles,onToggle}:{kind:"movie"|"series"|"watchlist";titles:Title[];onToggle:(t:Title)=>Promise<boolean>}){
  const [query,setQuery]=useState(""),[genre,setGenre]=useState(""),[sort,setSort]=useState("newest"),[loading,setLoading]=useState(kind==="watchlist"),[rows,setRows]=useState<Title[]>(kind==="watchlist"?[]:titles),[total,setTotal]=useState(kind==="watchlist"?0:titles.length),[page,setPage]=useState(1),[pages,setPages]=useState(1),[error,setError]=useState(""),[genres,setGenres]=useState<string[]>([]);
  useEffect(()=>{if(kind==="watchlist")return;api<{genres:string[]}>("/api/genres").then(data=>setGenres(data.genres)).catch(()=>setGenres([...new Set(titles.map(t=>t.genre))].sort()))},[kind,titles]);
  useEffect(()=>{
    let active=true;setLoading(true);setError("");
    if(kind==="watchlist"){
      api<{titles:Title[]}>("/api/watchlist").then(data=>{if(active){setRows(data.titles);setTotal(data.titles.length);setPages(1)}})
        .catch(loadError=>{if(active){setRows([]);setTotal(0);setError(loadError instanceof Error?loadError.message:"Unable to load My List")}})
        .finally(()=>{if(active)setLoading(false)});
      return()=>{active=false};
    }
    const timer=setTimeout(()=>{api<{titles:Title[];total:number;pages:number}>(`/api/titles?kind=${kind}&q=${encodeURIComponent(query)}&genre=${encodeURIComponent(genre)}&sort=${sort}&page=${page}&limit=24`)
      .then(data=>{if(active){setRows(current=>page===1?data.titles:[...current,...data.titles]);setTotal(data.total);setPages(data.pages)}})
      .catch(loadError=>{if(active){setRows([]);setTotal(0);setPages(1);setError(loadError instanceof Error?loadError.message:"Unable to load the catalog")}})
      .finally(()=>{if(active)setLoading(false)})},250);
    return()=>{active=false;clearTimeout(timer)}
  },[kind,query,genre,sort,page]);
  const toggleCatalogTitle=async(title:Title)=>{if(!await onToggle(title))return false;if(kind==="watchlist")setRows(current=>current.filter(t=>t.id!==title.id));else setRows(current=>current.map(t=>t.id===title.id?{...t,inWatchlist:!t.inWatchlist}:t));return true};
  return <main className="catalog-page"><div className="catalog-heading"><div><span className="eyebrow">{kind==="watchlist"?"YOUR COLLECTION":"THE LUMEN LIBRARY"}</span><h1>{kind==="movie"?"Movies":kind==="series"?"Series":"My List"}</h1><p>{kind==="watchlist"?"Saved for whenever you're ready":"Find something worth watching"}</p></div></div>
    {kind!=="watchlist"&&<div className="catalog-tools"><label className="catalog-search"><Search size={16}/><input value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}} placeholder="Search this library" aria-label="Search catalog"/></label><select value={genre} onChange={e=>{setGenre(e.target.value);setPage(1)}} aria-label="Filter by genre"><option value="">All genres</option>{genres.map(g=><option key={g}>{g}</option>)}</select><select value={sort} onChange={e=>{setSort(e.target.value);setPage(1)}} aria-label="Sort titles"><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="alphabetical">Alphabetical</option><option value="year">Release year</option></select><span>{total} results</span></div>}
    {error?<p className="provider-error" role="alert">{error}</p>:loading&&page===1 ? (
      <div className="poster-grid">{[1,2,3,4,5,6].map(i=><div className="skeleton-card" key={i}/>)}</div>
    ) : rows.length ? (
      <div className="poster-grid">{rows.map(t=><PosterCard key={t.id} title={t} onToggle={toggleCatalogTitle}/>)}</div>
    ) : (
      <EmptyState title={kind==="watchlist"?"Your list is waiting":"No titles found"} detail={kind==="watchlist"?"Save a title and it’ll appear here":"Try clearing filters or searching another keyword"}/>
    )}
    {!loading&&page<pages&&<button className="outline-button load-more" onClick={()=>setPage(value=>value+1)}>Load more titles</button>}
  </main>
}

function TitleDetail({onToggle}:{user:User|null;onToggle:(t:Title)=>Promise<boolean>;onToast:(v:string)=>void}){
  const {slug}=useParams(),navigate=useNavigate(),[title,setTitle]=useState<(Title&{seasons:Season[]})|null>(null),[loading,setLoading]=useState(true),[selectedSeason,setSelectedSeason]=useState<number>(0),[episodes,setEpisodes]=useState<Episode[]>([]),[related,setRelated]=useState<Title[]>([]);
  useEffect(()=>{setLoading(true);api<{title:Title&{seasons:Season[]}}>(`/api/titles/${slug}`).then(d=>{setTitle(d.title);if(d.title.seasons?.length)setSelectedSeason(d.title.seasons[0].id)}).catch(()=>setTitle(null)).finally(()=>setLoading(false))},[slug]);
  useEffect(()=>{if(selectedSeason)api<{episodes:Episode[]}>(`/api/seasons/${selectedSeason}/episodes`).then(d=>setEpisodes(d.episodes)).catch(()=>setEpisodes([]))},[selectedSeason]);
  useEffect(()=>{if(title)api<{titles:Title[]}>(`/api/titles?genre=${encodeURIComponent(title.genre)}&limit=8`).then(d=>setRelated(d.titles.filter(item=>item.id!==title.id))).catch(()=>setRelated([]))},[title]);
  if(loading)return <main className="detail-page"><SkeletonHero/></main>;
  if(!title)return <NotFound/>
  return <main className="detail-page"><section className="detail-hero" style={{backgroundImage:`linear-gradient(90deg,#090b10 3%,rgba(9,11,16,.84) 43%,rgba(9,11,16,.15)),linear-gradient(0deg,#090b10 0%,transparent 50%),url("${title.backdropUrl}")`}}><div className="detail-copy"><span className="eyebrow">{title.kind==="movie"?"FEATURE FILM":"LUMEN SERIES"}</span><h1>{title.name}</h1><div className="title-meta"><span>{title.year}</span><span className="rating-badge">{title.rating}</span><span>{title.duration}</span><span className="genre-pill">{title.genre}</span></div><p>{title.description}</p>{title.castCrew&&<p className="cast-crew"><strong>Cast &amp; crew</strong> {title.castCrew}</p>}<div className="hero-actions">{title.kind==="movie"&&title.hasPlayback?<button className="primary-button" onClick={()=>navigate(`/play/${title.slug}?type=movie&id=${title.id}`)}><Play size={16} fill="currentColor"/>Play</button>:title.trailerUrl?<a className="glass-button" href={title.trailerUrl} target="_blank" rel="noreferrer"><ArrowUpRight size={16}/>Trailer</a>:null}<button className="glass-button" onClick={async()=>{if(await onToggle(title))setTitle(current=>current?{...current,inWatchlist:!current.inWatchlist}:current)}}>{title.inWatchlist?<Check size={17}/>:<Plus size={17}/>}My List</button></div>{title.attribution&&<p className="media-credit">Source: <a href={title.sourceUrl} target="_blank" rel="noreferrer">{title.sourceProvider==="youtube"?"Official YouTube embed":title.sourceProvider==="commons"?"Wikimedia Commons":"Internet Archive"}</a> · {title.attribution}{title.licenseUrl&&<> · <a href={title.licenseUrl} target="_blank" rel="noreferrer">{title.licenseName||"License"}</a></>}</p>}</div></section>
    {title.kind==="series"&&<section className="episode-section"><div className="row-header"><div><h2>Episodes</h2><p>Choose a season and start watching</p></div><select className="season-select" value={selectedSeason} onChange={e=>setSelectedSeason(Number(e.target.value))} aria-label="Choose season">{title.seasons.map(s=><option value={s.id} key={s.id}>{s.title||`Season ${s.seasonNumber}`}</option>)}</select></div>{episodes.length?<div className="episode-list">{episodes.map(ep=><Link className={`episode-card ${ep.hasPlayback?"":"unavailable"}`} key={ep.id} to={`/title/${title.slug}/episode/${ep.id}`} aria-disabled={!ep.hasPlayback} onClick={event=>{if(!ep.hasPlayback)event.preventDefault()}}><div className="episode-thumb" style={{backgroundImage:`linear-gradient(0deg,#11141a,transparent),url("${ep.thumbnailUrl||title.backdropUrl}")`}}><span>{ep.hasPlayback?<Play size={14} fill="currentColor"/>:<Info size={14}/>}</span></div><div><span>{ep.episodeNumber}</span><strong>{ep.title}</strong><p>{ep.description}</p>{ep.attribution&&<small>Source: {ep.attribution} · {ep.licenseName}</small>}</div><small>{ep.runtime}</small></Link>)}</div>:<EmptyState title="No episodes published" detail="Episodes will appear when they’re published in Studio"/>}</section>}
    {related.length>0&&<section className="related-section"><div className="row-header"><div><h2>More like this</h2><p>More licensed titles in {title.genre}</p></div></div><div className="poster-row">{related.map(item=><PosterCard key={item.id} title={item} onToggle={onToggle}/>)}</div></section>}
  </main>
}
function EpisodeDetail({onToggle}:{onToggle:(t:Title)=>Promise<boolean>}){
  const {slug,episodeId}=useParams(),navigate=useNavigate();
  const [title,setTitle]=useState<(Title&{seasons:Season[]})|null>(null),[episode,setEpisode]=useState<Episode|null>(null),[loading,setLoading]=useState(true);
  useEffect(()=>{
    let active=true;
    void api<{title:Title&{seasons:Season[]}}>(`/api/titles/${slug}`).then(async data=>{
      for(const season of data.title.seasons){
        const episodes=await api<{episodes:Episode[]}>(`/api/seasons/${season.id}/episodes`);
        const match=episodes.episodes.find(item=>item.id===Number(episodeId));
        if(match){if(active){setTitle(data.title);setEpisode(match)}return}
      }
      if(active)setEpisode(null);
    }).catch(()=>{if(active)setEpisode(null)}).finally(()=>{if(active)setLoading(false)});
    return()=>{active=false};
  },[slug,episodeId]);
  if(loading)return <main className="detail-page"><SkeletonHero/></main>;
  if(!title||!episode)return <NotFound/>;
  return <main className="detail-page episode-detail-page"><Link className="player-back" to={`/title/${title.slug}`}><ArrowLeft size={17}/>Back to {title.name}</Link>
    <section className="detail-hero episode-detail-hero" style={{backgroundImage:`linear-gradient(90deg,#090b10 2%,rgba(9,11,16,.84) 45%,rgba(9,11,16,.15)),linear-gradient(0deg,#090b10 0%,transparent 50%),url("${episode.thumbnailUrl||title.backdropUrl}")`}}>
      <div className="detail-copy"><span className="eyebrow">SEASON EPISODE</span><h1>{episode.title}</h1><div className="title-meta"><span>{title.name}</span><span>Episode {episode.episodeNumber}</span><span>{episode.runtime}</span></div><p>{episode.description}</p>
        <div className="hero-actions">{episode.hasPlayback&&<button className="primary-button" onClick={()=>navigate(`/play/${title.slug}?episode=${episode.id}`)}><Play size={16} fill="currentColor"/>Play episode</button>}<button className="glass-button" onClick={async()=>{if(await onToggle(title))setTitle(current=>current?{...current,inWatchlist:!current.inWatchlist}:current)}}>{title.inWatchlist?<Check size={17}/>:<Plus size={17}/>}My List</button></div>
        {episode.attribution&&<p className="media-credit">Source attribution: {episode.attribution} · <a href={episode.sourceUrl} target="_blank" rel="noreferrer">Source item</a>{episode.licenseUrl&&<> · <a href={episode.licenseUrl} target="_blank" rel="noreferrer">{episode.licenseName||"License"}</a></>}</p>}
      </div>
    </section>
  </main>;
}

function PlayerPage(){
  const {slug}=useParams(),navigate=useNavigate(),location=useLocation(),search=new URLSearchParams(location.search);
  const [title,setTitle]=useState<(Title&{seasons:Season[]})|null>(null),[episode,setEpisode]=useState<Episode|null>(null),[playback,setPlayback]=useState<Playback|null>(null);
  const [episodes,setEpisodes]=useState<Episode[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),videoRef=useRef<HTMLVideoElement>(null),lastProgressSave=useRef(0);
  useEffect(()=>{
    let active=true;
    const load=async()=>{
      setLoading(true);setError("");setTitle(null);setEpisode(null);setPlayback(null);
      try{
        const {title:detail}=await api<{title:Title&{seasons:Season[]}}>(`/api/titles/${slug}`);
        if(!active)return;setTitle(detail);
        const allEpisodes:Episode[]=[];
        for(const season of detail.seasons){
          const data=await api<{episodes:Episode[]}>(`/api/seasons/${season.id}/episodes`);
          allEpisodes.push(...data.episodes);
        }
        setEpisodes(allEpisodes);
        const episodeId=Number(search.get("episode"));
        if(episodeId){
          const selected=allEpisodes.find(item=>item.id===episodeId);
          if(!selected)throw new Error("This episode is unavailable.");
          const media=await api<Playback>(`/api/playback/episodes/${selected.id}`);
          if(active){setEpisode(selected);setPlayback(media)}
        }else{
          const media=await api<Playback>(`/api/playback/title/${slug}`);
          if(active)setPlayback(media);
        }
      }catch(loadError){if(active)setError(loadError instanceof Error?loadError.message:"Playback is unavailable")}
      finally{if(active)setLoading(false)}
    };
    void load();return()=>{active=false};
  },[slug,location.search]);
  const saveProgress=(position:number,duration:number)=>{
    if(!title)return;
    void api("/api/progress",{method:"PUT",body:JSON.stringify({titleId:title.id,episodeId:episode?.id,positionSeconds:position,durationSeconds:duration})}).catch(()=>{});
  };
  useEffect(()=>{
    const onKey=(event:KeyboardEvent)=>{
      if(event.target instanceof HTMLElement&&["INPUT","TEXTAREA","SELECT"].includes(event.target.tagName))return;
      const video=videoRef.current;if(!video||playback?.playbackType==="youtube")return;
      if(event.code==="Space"){event.preventDefault();if(video.paused)void video.play();else video.pause()}
      if(event.key==="ArrowLeft")video.currentTime=Math.max(0,video.currentTime-10);
      if(event.key==="ArrowRight")video.currentTime=Math.min(video.duration||Infinity,video.currentTime+10);
      if(event.key.toLowerCase()==="m")video.muted=!video.muted;
      if(event.key.toLowerCase()==="f")void (video.requestFullscreen?.()??Promise.resolve());
    };
    window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey);
  },[playback]);
  const goToEpisode=(item:Episode)=>{
    if(!item.hasPlayback)return;
    navigate(`/play/${slug}?episode=${item.id}`);
  };
  const index=episode?episodes.findIndex(item=>item.id===episode.id):-1;
  const previous=index>0?episodes[index-1]:undefined,next=index>=0?episodes[index+1]:undefined;
  return <main className="player-page">
    <Link className="player-back" to={`/title/${slug}`}><ArrowLeft size={17}/>Back to details</Link>
    <div className="player-heading"><div><span className="eyebrow">{episode?"NOW PLAYING":"FEATURE FILM"}</span><h1>{episode?episode.title:title?.name||"Loading title"}</h1></div>
      {playback?.sourceUrl&&<a href={playback.sourceUrl} target="_blank" rel="noreferrer">Source: {playback.sourceProvider==="youtube"?"Official YouTube embed":playback.sourceProvider==="commons"?"Wikimedia Commons":"Internet Archive"}<ArrowUpRight size={13}/></a>}
    </div>
    <div className="player-shell">
      {loading?<div className="player-placeholder"><span className="loading-spinner"/><h2>Preparing playback</h2></div>
        :error?<div className="player-placeholder"><Clapperboard size={28}/><h2>Playback unavailable</h2><p>{error}</p><button className="outline-button" onClick={()=>window.location.reload()}>Try again</button></div>
        :playback?.playbackType==="youtube"?<YouTubePlayback key={`${title?.id}-${episode?.id??"movie"}`} media={playback} titleId={title?.id??0} episodeId={episode?.id} onProgress={saveProgress} onError={setError} onEnded={()=>{if(next)goToEpisode(next)}}/>
        :playback?.playbackUrl?<video ref={videoRef} controls playsInline autoPlay className="native-player" src={playback.playbackUrl}
          onLoadedMetadata={async event=>{try{const data=await api<{titles:Record<string,unknown>[]}>("/api/progress/continue");const row=data.titles.find(item=>item.title_id===title?.id&&(episode?item.episode_id===episode.id:!item.episode_id));const position=Number(row?.position_seconds||0);if(position>5&&position<event.currentTarget.duration)event.currentTarget.currentTime=position}catch{/* Resume is unavailable until progress exists. */}}}
          onTimeUpdate={event=>{const video=event.currentTarget;if(video.currentTime-lastProgressSave.current>=10){lastProgressSave.current=video.currentTime;saveProgress(video.currentTime,video.duration||0)}}}
          onPause={event=>saveProgress(event.currentTarget.currentTime,event.currentTarget.duration||0)}
          onEnded={event=>{saveProgress(event.currentTarget.currentTime,event.currentTarget.duration||0);if(next)goToEpisode(next)}}
          onError={()=>setError("The provider could not play this file. It may have been removed or use an unsupported format.")}/>
        :<div className="player-placeholder"><Clapperboard size={28}/><h2>No verified playback source</h2><p>This title is not available for playback.</p></div>}
    </div>
    {playback?.attribution&&<p className="player-attribution">Attribution: {playback.attribution}{playback.licenseUrl&&<> · <a href={playback.licenseUrl} target="_blank" rel="noreferrer">{playback.licenseName||"License"}</a></>}</p>}
    {episode&&<div className="player-episode-controls"><button className="outline-button" onClick={()=>previous&&goToEpisode(previous)} disabled={!previous}>Previous episode</button><button className="outline-button" onClick={()=>next&&goToEpisode(next)} disabled={!next}>Next episode<ArrowRight size={14}/></button><span>Shortcuts: Space play/pause · ←/→ seek · M mute · F fullscreen</span></div>}
  </main>
}

function YouTubePlayback({media,titleId,episodeId,onProgress,onError,onEnded,onStarted}:{media:Playback;titleId:number;episodeId?:number;onProgress:(position:number,duration:number)=>void;onError:(message:string)=>void;onEnded:()=>void;onStarted?:()=>void}){
  const target=useRef<HTMLDivElement>(null),callbacks=useRef<{onProgress:(position:number,duration:number)=>void;onError:(message:string)=>void;onEnded:()=>void;onStarted?:()=>void}>({onProgress,onError,onEnded});
  callbacks.current={onProgress,onError,onEnded,onStarted};
  useEffect(()=>{
    let player:YoutubePlayer|undefined,timer:number|undefined,cancelled=false;
    const save=()=>{if(player){const position=player.getCurrentTime(),duration=player.getDuration();if(Number.isFinite(position)&&Number.isFinite(duration)&&duration>0)callbacks.current.onProgress(position,duration)}};
    void loadYouTubeApi().then(async()=>{
      if(cancelled||!target.current||!window.YT)return;
      player=new window.YT.Player(target.current,{videoId:media.videoId,playerVars:{controls:1,playsinline:1,enablejsapi:1,origin:window.location.origin,rel:0},events:{
        onReady:async event=>{try{const data=await api<{titles:Record<string,unknown>[]}>("/api/progress/continue");const row=data.titles.find(item=>item.title_id===titleId&&(episodeId?item.episode_id===episodeId:!item.episode_id));const position=Number(row?.position_seconds||0);if(position>5)event.target.seekTo(position,true)}catch{/* A new profile has nothing to resume. */}},
        onStateChange:event=>{if(event.data===window.YT?.PlayerState.PLAYING){callbacks.current.onStarted?.();timer=window.setInterval(save,10000)}else{if(timer)window.clearInterval(timer);timer=undefined;save();if(event.data===window.YT?.PlayerState.ENDED)callbacks.current.onEnded()}},
        onError:event=>callbacks.current.onError(event.data===101||event.data===150?"The video owner does not allow embedding.":"YouTube reports this video is unavailable."),
      }});
    }).catch(error=>callbacks.current.onError(error instanceof Error?error.message:"YouTube player could not load."));
    return()=>{cancelled=true;if(timer)window.clearInterval(timer);save();player?.destroy()};
  },[media.videoId,titleId,episodeId]);
  return <div className="youtube-player" ref={target} aria-label="Official YouTube player"/>;
}

function AuthModal({mode,setMode,close,setUser,onToast}:{mode:"login"|"register";setMode:(v:"login"|"register")=>void;close:()=>void;setUser:(u:User)=>void;onToast:(v:string)=>void}){
  const [name,setName]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[busy,setBusy]=useState(false);
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);try{const d=await api<{user:User}>(`/api/auth/${mode}`,{method:"POST",body:JSON.stringify({name,email,password})});setUser(d.user);close();onToast(mode==="login"?`Welcome back, ${d.user.displayName}`:"Your profile is ready")}catch(error){onToast(error instanceof Error?error.message:"Unable to continue")}finally{setBusy(false)}};
  return <div className="modal-backdrop auth-backdrop" onMouseDown={e=>e.target===e.currentTarget&&close()}>
    <div className="auth-modal" role="dialog" aria-modal="true">
      <button className="modal-close" onClick={close} aria-label="Close"><X size={19}/></button>
      <div className="auth-logo"><span className="brand-mark"><span/></span></div>
      <span className="eyebrow">{mode==="login"?"WELCOME BACK":"MAKE YOURSELF AT HOME"}</span>
      <h2>{mode==="login"?"Lumen missed you":"A better kind of watchlist"}</h2>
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
      <h2>{mode==="login"?"Lumen missed you":"Create your profile"}</h2>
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
  const location=useLocation();
  const accountPath=location.pathname.replace(/\/+$/, "")||"/account";
  const sections=["overview","profile","security","billing","membership"] as const;
  const section=accountPath.startsWith("/account/")?accountPath.slice("/account/".length):"";
  if(!sections.includes(section as typeof sections[number]))return <Navigate to="/account/overview" replace/>;
  return <main className="account-page">
    <div className="account-heading"><div><span className="eyebrow">YOUR LUMEN ACCOUNT</span><h1>Account settings</h1><p>Your account, your preferences, all in one place.</p></div><button className="account-signout" onClick={onSignOut}><LogOut size={15}/>Sign out</button></div>
    <div className="account-layout">
      <aside className="account-sidebar" aria-label="Account settings navigation">
        <span className="account-sidebar-label">SETTINGS</span>
        <NavLink end to="/account/overview" className={({isActive})=>isActive?"account-tab active":"account-tab"}><Settings size={16}/>Overview</NavLink>
        <NavLink end to="/account/profile" className={({isActive})=>isActive?"account-tab active":"account-tab"}><UserRound size={16}/>Profile</NavLink>
        <NavLink end to="/account/security" className={({isActive})=>isActive?"account-tab active":"account-tab"}><Shield size={16}/>Security</NavLink>
        <NavLink end to="/account/billing" className={({isActive})=>isActive?"account-tab active":"account-tab"}><CreditCard size={16}/>Billing</NavLink>
        <NavLink end to="/account/membership" className={({isActive})=>isActive?"account-tab active":"account-tab"}><Crown size={16}/>Membership</NavLink>
      </aside>
      <section className="account-content">
        {section==="overview"&&<AccountOverview user={user}/>}
        {section==="profile"&&<AccountProfile user={user} setUser={setUser} onToast={onToast}/>}
        {section==="security"&&<AccountSecurity onToast={onToast} onSignOut={onSignOut}/>}
        {section==="billing"&&<AccountBilling/>}
        {section==="membership"&&<AccountMembership/>}
      </section>
    </div>
  </main>
}
function AccountOverview({user}:{user:User}){
  return <div className="account-panel-stack">
    <div className="account-panel-heading"><span className="eyebrow">ACCOUNT OVERVIEW</span><h2>Welcome back, {user.displayName}.</h2><p>Here is a quick look at your Lumen account.</p></div>
    <section className="membership-banner"><div className="membership-emblem"><Crown size={23}/></div><div className="membership-copy"><span className="eyebrow">YOUR MEMBERSHIP</span><h2>Lumen Free</h2><p>You are on the free plan. Explore your membership details and future Premium options.</p></div><span className="plan-status">CURRENT PLAN</span></section>
    <div className="account-overview-grid">
      <Link to="/account/profile" className="account-shortcut"><span className="settings-icon"><UserRound size={18}/></span><span><strong>Personal information</strong><small>{user.email}</small></span><ChevronRight size={17}/></Link>
      <Link to="/account/security" className="account-shortcut"><span className="settings-icon"><Shield size={18}/></span><span><strong>Sign-in & security</strong><small>Manage your password</small></span><ChevronRight size={17}/></Link>
      <Link to="/account/billing" className="account-shortcut"><span className="settings-icon"><CreditCard size={18}/></span><span><strong>Billing settings</strong><small>Payment details and history</small></span><ChevronRight size={17}/></Link>
      <Link to="/account/membership" className="account-shortcut"><span className="settings-icon"><Crown size={18}/></span><span><strong>Lumen Premium</strong><small>Explore membership</small></span><ChevronRight size={17}/></Link>
    </div>
    <section className="settings-card account-identity"><span className="eyebrow">ACCOUNT DETAILS</span><div className="identity-row"><span className="avatar identity-avatar">{user.avatar==="spark"?"L":user.displayName.charAt(0).toUpperCase()}</span><div><strong>{user.displayName}</strong><small>{user.email}</small></div><span className="plan-status">ACTIVE</span></div></section>
  </div>
}
function AccountProfile({user,setUser,onToast}:{user:User;setUser:(u:User)=>void;onToast:(v:string)=>void}){
  const [displayName,setDisplayName]=useState(user.displayName),[avatar,setAvatar]=useState(user.avatar),[email,setEmail]=useState(user.email);
  const saveProfile=async(e:React.FormEvent)=>{e.preventDefault();try{const d=await api<{user:User}>("/api/account/profile",{method:"PATCH",body:JSON.stringify({displayName,avatar})});setUser(d.user);onToast("Profile updated")}catch(error){onToast(error instanceof Error?error.message:"Unable to update profile")}};
  const saveEmail=async(e:React.FormEvent)=>{e.preventDefault();try{const d=await api<{user:User}>("/api/account/email",{method:"PATCH",body:JSON.stringify({email})});setUser(d.user);onToast("Email updated")}catch(error){onToast(error instanceof Error?error.message:"Unable to update email")}};
  return <div className="account-panel-stack"><div className="account-panel-heading"><span className="eyebrow">PERSONAL DETAILS</span><h2>Profile</h2><p>Update the information associated with your Lumen account.</p></div>
    <section className="settings-card"><div className="settings-card-heading"><span className="settings-icon"><UserRound size={17}/></span><div><h2>Display profile</h2><p>Your name and avatar across Lumen.</p></div></div><form onSubmit={saveProfile}><label>Display name<input value={displayName} onChange={e=>setDisplayName(e.target.value)} required minLength={2}/></label><fieldset><legend>Choose an avatar</legend><div className="avatar-options">{["spark","moon","wave","sun"].map(a=><button type="button" key={a} className={avatar===a?"avatar-choice selected":"avatar-choice"} onClick={()=>setAvatar(a)} aria-label={"Use "+a+" avatar"}><span>{a==="spark"?"L":a==="moon"?"M":a==="wave"?"W":"S"}</span></button>)}</div></fieldset><button className="primary-button">Save profile</button></form></section>
    <section className="settings-card"><div className="settings-card-heading"><span className="settings-icon"><Settings size={17}/></span><div><h2>Email address</h2><p>Your email is used to sign in to Lumen.</p></div></div><form onSubmit={saveEmail}><label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><button className="secondary-button">Update email</button></form></section>
  </div>
}
function AccountSecurity({onToast,onSignOut}:{onToast:(v:string)=>void;onSignOut:()=>void}){
  const [currentPassword,setCurrentPassword]=useState(""),[newPassword,setNewPassword]=useState("");
  const savePassword=async(e:React.FormEvent)=>{e.preventDefault();try{await api("/api/account/password",{method:"PATCH",body:JSON.stringify({currentPassword,newPassword})});setCurrentPassword("");setNewPassword("");onToast("Password updated")}catch(error){onToast(error instanceof Error?error.message:"Unable to update password")}};
  const deleteAccount=async()=>{if(!confirm("Delete your Lumen account and all private data? This cannot be undone."))return;try{await api("/api/account",{method:"DELETE"});onSignOut()}catch(error){onToast(error instanceof Error?error.message:"Unable to delete account")}};
  return <div className="account-panel-stack"><div className="account-panel-heading"><span className="eyebrow">PROTECT YOUR ACCOUNT</span><h2>Security</h2><p>Manage your password and account access.</p></div>
    <section className="settings-card"><div className="settings-card-heading"><span className="settings-icon"><Shield size={17}/></span><div><h2>Change password</h2><p>Choose a strong password you do not use elsewhere.</p></div></div><form onSubmit={savePassword}><label>Current password<input type="password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} required autoComplete="current-password"/></label><label>New password<input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} required minLength={8} autoComplete="new-password"/></label><p className="form-hint">Use at least 8 characters, including a letter and a number.</p><button className="secondary-button">Update password</button></form></section>
    <section className="settings-card danger-card"><div><h2>Delete account</h2><p>Permanently remove your account, watchlist, and playback history.</p></div><button className="danger-button" onClick={deleteAccount}><Trash2 size={15}/>Delete account</button></section>
  </div>
}
function AccountBilling(){
  return <div className="account-panel-stack"><div className="account-panel-heading"><span className="eyebrow">PAYMENTS & INVOICES</span><h2>Billing settings</h2><p>Manage payment information and review subscription charges.</p></div>
    <section className="settings-card billing-card"><div className="billing-summary"><span className="settings-icon"><CreditCard size={18}/></span><div><h2>Payment methods</h2><p>No payment method is attached to this account.</p></div><span className="plan-status free-status">NOT SET UP</span></div><div className="billing-details"><div><span>Current plan</span><strong>Lumen Free</strong></div><div><span>Next payment</span><strong>None scheduled</strong></div><div><span>Payment method</span><strong>Not added</strong></div></div><p className="billing-note">Lumen does not currently collect subscription payments. Payment methods, invoices, and billing history will become available if paid memberships launch.</p></section>
    <section className="settings-card"><div className="settings-card-heading"><span className="settings-icon"><Info size={17}/></span><div><h2>Billing history</h2><p>No invoices or subscription payments exist for this account.</p></div></div><div className="billing-empty">There is nothing to display yet.</div></section>
  </div>
}
function AccountMembership(){
  return <div className="account-panel-stack"><div className="account-panel-heading"><span className="eyebrow">YOUR LUMEN PLAN</span><h2>Membership</h2><p>See your current plan and what is on the horizon.</p></div>
    <section className="membership-banner"><div className="membership-emblem"><Crown size={23}/></div><div className="membership-copy"><span className="eyebrow">CURRENT MEMBERSHIP</span><h2>Lumen Free</h2><p>Your account is active. There is no subscription charge.</p></div><span className="plan-status">ACTIVE</span></section>
    <section className="premium-card"><div className="premium-content"><span className="premium-kicker"><Crown size={14}/>THE NEXT LEVEL OF LUMEN</span><h2>Make room for more.</h2><p>We are shaping Lumen Premium with an elevated viewing experience and more ways to enjoy your library. Premium is not available to purchase yet.</p><div className="premium-benefits"><span><Check size={14}/>An enhanced viewing experience</span><span><Check size={14}/>More ways to personalize your library</span><span><Check size={14}/>A membership built around movie lovers</span></div></div><div className="premium-action"><span>COMING SOON</span><button type="button" disabled aria-disabled="true">Premium coming soon</button><small>No charge. No commitment.</small></div></section>
  </div>
}
function Studio({onToast,onUpdated}:{onToast:(v:string)=>void;onUpdated:()=>Promise<void>}){
  const [titles,setTitles]=useState<Title[]>([]),[counts,setCounts]=useState<Record<string,number>>({}),[members,setMembers]=useState<Record<string,unknown>[]>([]),[tab,setTab]=useState<"library"|"members"|"series"|"providers">("library"),[filter,setFilter]=useState(""),[formOpen,setFormOpen]=useState(false),[editing,setEditing]=useState<Title|null>(null);
  const empty:Title={id:0,slug:"",name:"",kind:"movie",year:new Date().getFullYear(),genre:"",rating:"Unrated",duration:"",description:"",posterUrl:"",backdropUrl:"",trailerUrl:"",videoUrl:"",featured:false,status:"draft"};
  const [form,setForm]=useState<Title>(empty);
  const load=async()=>{try{const [td,sm,mb]=await Promise.all([api<{titles:Title[]}>("/api/admin/titles"),api<{counts:Record<string,number>}>("/api/admin/summary"),api<{members:Record<string,unknown>[]}>(`/api/admin/members?q=${encodeURIComponent(filter)}`)]);setTitles(td.titles);setCounts(sm.counts);setMembers(mb.members)}catch(error){onToast(error instanceof Error?error.message:"Could not load Studio")}};
  useEffect(()=>{void load()},[]);
  useEffect(()=>{const timer=setTimeout(()=>{if(tab==="members")void load()},300);return()=>clearTimeout(timer)},[filter]);
  const open=(title?:Title)=>{setEditing(title??null);setForm(title?{...title}:empty);setFormOpen(true)};
  const submit=async(e:React.FormEvent)=>{e.preventDefault();try{await api(`/api/admin/titles${editing?`/${editing.id}`:""}`,{method:editing?"PUT":"POST",body:JSON.stringify(form)});setFormOpen(false);await Promise.all([load(),onUpdated()]);onToast(editing?"Title updated":form.status==="published"?"Title published":"Title saved as a draft")}catch(error){onToast(error instanceof Error?error.message:"Unable to save title")}};
  const remove=async(title:Title)=>{if(!confirm(`Delete "${title.name}"?`))return;try{await api(`/api/admin/titles/${title.id}`,{method:"DELETE"});await Promise.all([load(),onUpdated()]);onToast("Title deleted")}catch(error){onToast(error instanceof Error?error.message:"Unable to delete title")}};
  const filtered=titles.filter(t=>`${t.name} ${t.genre} ${t.kind}`.toLowerCase().includes(filter.toLowerCase()));
  return <main className="studio"><div className="studio-heading"><div><span className="eyebrow"><Shield size={13}/>LUMEN STUDIO</span><h1>Welcome to Lumen Studio.</h1><p>Manage the complete Lumen library.</p></div><button className="primary-button" onClick={()=>open()}><Plus size={17}/>Add a title</button></div>
    <div className="stat-grid">{[
      ["Total titles",counts.titles],["Movies",counts.movies],["Series",counts.series],["Seasons",counts.seasons],["Episodes",counts.episodes],["Members",counts.members],["Published",counts.published],["Drafts",counts.drafts]
    ].map(([label,value])=><div className="stat-card" key={String(label)}><span>{label}</span><strong>{Number(value||0).toLocaleString()}</strong></div>)}</div>
    <div className="studio-tabs"><button className={tab==="library"?"active":""} onClick={()=>setTab("library")}>Library</button><button className={tab==="providers"?"active":""} onClick={()=>setTab("providers")}>Discover content</button><button className={tab==="members"?"active":""} onClick={()=>setTab("members")}>Members</button><button className={tab==="series"?"active":""} onClick={()=>setTab("series")}>Series structure</button></div>
    {tab==="providers"&&<ProviderImport series={titles.filter(t=>t.kind==="series")} onToast={onToast} onImported={async()=>{await Promise.all([load(),onUpdated()])}}/>}
    {tab==="library"&&<section className="library-panel"><div className="library-toolbar"><label className="table-search"><Search size={16}/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Find a title"/></label><span>{filtered.length} titles</span></div><div className="table-wrap"><table><thead><tr><th>Title</th><th>Type</th><th>Year</th><th>Genre</th><th>Source / Rights</th><th>Status</th><th/></tr></thead><tbody>{filtered.map(t=><tr key={t.id}><td><div className="table-title"><img src={t.posterUrl} alt=""/><span><strong>{t.name}</strong><small>{t.duration}</small></span></div></td><td>{t.kind}</td><td>{t.year}</td><td>{t.genre}</td><td>{t.sourceProvider?<><span>{t.sourceProvider}</span><small className="rights-line">{t.licenseName||"License unavailable"} · {t.rightsVerified?"rights reviewed":"review needed"} · {t.playbackVerified?"playback verified":"playback unverified"}</small></>:<span className="draft-status">No verified source</span>}</td><td><span className={t.status==="published"?"published":"draft-status"}>{t.status}{t.sourceProvider&&(!t.rightsVerified||!t.playbackVerified)?" · unverified":""}</span></td><td><div className="row-menu"><button onClick={()=>open(t)} aria-label={`Edit ${t.name}`}><Settings size={15}/></button>{t.kind==="series"&&<button onClick={()=>setTab("series")} aria-label={`Manage seasons for ${t.name}`}><Clapperboard size={15}/></button>}<button onClick={()=>remove(t)} aria-label={`Delete ${t.name}`}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div></section>}
    {tab==="members"&&<section className="library-panel"><div className="library-toolbar"><label className="table-search"><Search size={16}/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Search members"/></label></div><div className="table-wrap"><table><thead><tr><th>Member</th><th>Email</th><th>Registered</th><th>Status</th><th/></tr></thead><tbody>{members.map((m)=><tr key={String(m.id)}><td>{String(m.displayName||m.name)}</td><td>{String(m.email)}</td><td>{String(m.createdAt).slice(0,10)}</td><td><span className={m.disabled?"draft-status":"published"}>{m.disabled?"Disabled":"Active"}</span></td><td><button className="outline-button" onClick={async()=>{await api(`/api/admin/members/${m.id}`,{method:"PATCH",body:JSON.stringify({disabled:!m.disabled})});await load();onToast(m.disabled?"Member re-enabled":"Member disabled")}}>{m.disabled?"Enable":"Disable"}</button></td></tr>)}</tbody></table></div></section>}
    {tab==="series"&&<SeriesManager series={titles.filter(t=>t.kind==="series")} onToast={onToast}/>}
    {formOpen&&<TitleForm title={form} editing={Boolean(editing)} busy={false} setTitle={setForm} close={()=>setFormOpen(false)} submit={submit}/>}
  </main>
}
function ProviderImport({series,onToast,onImported}:{series:Title[];onToast:(v:string)=>void;onImported:()=>Promise<void>}){
  const [provider,setProvider]=useState<"all"|"archive"|"commons"|"youtube">("all"),[query,setQuery]=useState(""),[searchedQuery,setSearchedQuery]=useState(""),[results,setResults]=useState<ProviderCandidate[]>([]);
  const [page,setPage]=useState(1),[hasMore,setHasMore]=useState(false),[skipped,setSkipped]=useState(0),[total,setTotal]=useState<number|null>(null),[cached,setCached]=useState(false),[warnings,setWarnings]=useState<string[]>([]);
  const [selected,setSelected]=useState<ProviderCandidate|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const [previewPlayed,setPreviewPlayed]=useState(false),[rightsConfirmed,setRightsConfirmed]=useState(false),[completenessConfirmed,setCompletenessConfirmed]=useState(false),[artworkConfirmed,setArtworkConfirmed]=useState(false),[kind,setKind]=useState<"movie"|"episode">("movie");
  const [name,setName]=useState(""),[genre,setGenre]=useState(""),[year,setYear]=useState(""),[duration,setDuration]=useState(""),[description,setDescription]=useState(""),[posterUrl,setPosterUrl]=useState("");
  const [seriesId,setSeriesId]=useState(0),[seasons,setSeasons]=useState<Season[]>([]),[seasonId,setSeasonId]=useState(0),[episodeNumber,setEpisodeNumber]=useState("1");
  const [youtubeId,setYoutubeId]=useState(""),[youtubeChannel,setYoutubeChannel]=useState(""),[youtubeEmbedConfirmed,setYoutubeEmbedConfirmed]=useState(false);
  const [youtubeInfo,setYoutubeInfo]=useState<{videoId:string;title:string;channel:string;sourceUrl:string}|null>(null);
  const [imports,setImports]=useState<RecentImport[]>([]),[reviewing,setReviewing]=useState<RecentImport|null>(null),[reviewPlayed,setReviewPlayed]=useState(false),[reviewRights,setReviewRights]=useState(false);
  const youtubeMedia:Playback={playbackUrl:"",playbackType:"youtube",videoId:youtubeId,sourceProvider:"youtube",sourceUrl:`https://www.youtube.com/watch?v=${youtubeId}`,licenseName:"YouTube official embed",licenseUrl:"https://www.youtube.com/t/terms",attribution:youtubeChannel};
  const loadImports=async()=>{try{const data=await api<{imports:RecentImport[]}>("/api/admin/imports/recent");setImports(data.imports);return data.imports}catch(loadError){onToast(loadError instanceof Error?loadError.message:"Unable to load recent imports");return []}};
  useEffect(()=>{void loadImports()},[]);
  useEffect(()=>{
    if(!seriesId){setSeasons([]);setSeasonId(0);return}
    api<{seasons:Season[]}>(`/api/admin/titles/${seriesId}/seasons`).then(data=>{setSeasons(data.seasons);setSeasonId(data.seasons[0]?.id??0)}).catch(loadError=>onToast(loadError instanceof Error?loadError.message:"Unable to load seasons"));
  },[seriesId]);
  const searchPage=async(searchTerm:string,targetPage:number,refresh=false)=>{
    setError("");setSelected(null);setBusy(true);
    if(targetPage===1)setResults([]);
    try{
      const params=new URLSearchParams({provider,q:searchTerm,page:String(targetPage)});
      if(refresh)params.set("refresh","1");
      const data=await api<ProviderSearchResponse>(`/api/admin/providers/search?${params}`);
      setResults(data.results);setPage(data.page);setHasMore(data.hasMore);setSkipped(data.skipped);setTotal(data.total);setCached(data.cached);setWarnings(data.warnings);setSearchedQuery(searchTerm);
    }catch(searchError){setError(searchError instanceof Error?searchError.message:"Provider search failed. Try again later.")}
    finally{setBusy(false)}
  };
  const search=async(event:React.FormEvent)=>{event.preventDefault();await searchPage(query.trim(),1)};
  const choose=(candidate:ProviderCandidate)=>{
    setError("");setSelected(candidate);setPreviewPlayed(false);setRightsConfirmed(false);setCompletenessConfirmed(false);setArtworkConfirmed(false);setName(candidate.title);setGenre(candidate.genre||"");setYear(candidate.year?String(candidate.year):"");setDuration(candidate.duration||"");
    setDescription(candidate.description);setPosterUrl(candidate.posterUrl);
  };
  const importSelected=async()=>{
    setError("");setBusy(true);
    try{
      if(provider==="youtube"){
        await api("/api/admin/providers/youtube",{method:"POST",body:JSON.stringify({videoId:youtubeId,channel:youtubeChannel,kind,name,genre,year:Number(year),duration,description,posterUrl,seasonId,episodeNumber:Number(episodeNumber),rightsConfirmed,embeddingConfirmed:youtubeEmbedConfirmed,playbackConfirmed:previewPlayed,completenessConfirmed,artworkConfirmed})});
      }else if(selected){
        await api("/api/admin/providers/import",{method:"POST",body:JSON.stringify({provider:selected.provider,sourceId:selected.sourceId,kind,name,genre,year:Number(year),duration,description,posterUrl,seasonId,episodeNumber:Number(episodeNumber),rightsConfirmed,playbackConfirmed:previewPlayed,completenessConfirmed,artworkConfirmed})});
      }
      onToast("Imported as a draft. Review it in Library before publishing.");
      setSelected(null);setResults([]);setPreviewPlayed(false);setRightsConfirmed(false);setCompletenessConfirmed(false);setArtworkConfirmed(false);setYoutubeId("");setYoutubeInfo(null);await Promise.all([onImported(),loadImports()]);
    }catch(importError){setError(importError instanceof Error?importError.message:"Could not import this source")}
    finally{setBusy(false)}
  };
  const youtubeIdValid=/^[A-Za-z0-9_-]{11}$/.test(youtubeId);
  const selectedEligible=provider==="youtube"?youtubeIdValid&&youtubeInfo?.videoId===youtubeId&&youtubeChannel.trim().toLocaleLowerCase()===youtubeInfo.channel.trim().toLocaleLowerCase():Boolean(selected?.eligible);
  const completeFields=kind==="episode"?Boolean(seasonId&&Number(episodeNumber)>0&&name.trim()):Boolean(name.trim()&&genre.trim()&&description.trim()&&Number(year)>=1888&&posterUrl.trim());
  const canImport=selectedEligible&&rightsConfirmed&&completenessConfirmed&&artworkConfirmed&&previewPlayed&&completeFields&&(provider!=="youtube"||youtubeEmbedConfirmed)&&!busy;
  const inspectYouTube=async()=>{
    setError("");setYoutubeInfo(null);setBusy(true);
    try{
      const info=await api<{title:string;channel:string;sourceUrl:string}>("/api/admin/providers/youtube/inspect",{method:"POST",body:JSON.stringify({videoId:youtubeId})});
      setYoutubeInfo({videoId:youtubeId,...info});setName(info.title);setYoutubeChannel(info.channel);setPosterUrl(`https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`);
    }catch(inspectError){setError(inspectError instanceof Error?inspectError.message:"Unable to verify this YouTube video")}
    finally{setBusy(false)}
  };
  const refreshSource=async(item:RecentImport)=>{
    if(item.status==="published"&&!confirm(`Refresh "${item.name}"? This will unpublish it until it is previewed again.`))return;
    setError("");setBusy(true);
    try{const result=await api<{available:boolean;message:string}>("/api/admin/providers/refresh",{method:"POST",body:JSON.stringify({kind:item.kind==="movie"?"title":"episode",id:item.id})});onToast(result.message);setReviewPlayed(false);setReviewRights(false);const [fresh]=await Promise.all([loadImports(),onImported()]);setReviewing(result.available?fresh.find(entry=>entry.id===item.id&&entry.kind===item.kind)??null:null)}
    catch(refreshError){setError(refreshError instanceof Error?refreshError.message:"Unable to refresh this source")}
    finally{setBusy(false)}
  };
  const reverify=async()=>{
    if(!reviewing)return;setBusy(true);setError("");
    try{await api("/api/admin/providers/reverify",{method:"POST",body:JSON.stringify({kind:reviewing.kind==="movie"?"title":"episode",id:reviewing.id,rightsConfirmed:reviewRights,playbackConfirmed:reviewPlayed})});onToast("Source re-verified. Publish the draft from the library.");setReviewing(null);await Promise.all([loadImports(),onImported()])}
    catch(verifyError){setError(verifyError instanceof Error?verifyError.message:"Unable to verify this source")}
    finally{setBusy(false)}
  };
  return <section className="provider-import">
    <div className="provider-intro"><div><span className="eyebrow">LICENSED MEDIA SOURCES</span><h2>Discover real titles</h2><p>Search public provider metadata, preview the actual video, confirm item-level rights, then import as a draft. Nothing is auto-published.</p></div>
      <p className="provider-policy">Internet Archive and Commons imports are limited to public-domain and CC BY / CC BY-SA licenses. YouTube embeds require an explicit rights-holder and embed check.</p>
    </div>
    <div className="provider-search-panel">
      <div className="provider-toolbar"><label>Provider<select value={provider} onChange={event=>{setProvider(event.target.value as typeof provider);setSelected(null);setResults([]);setSearchedQuery("");setPage(1);setHasMore(false);setPreviewPlayed(false);setRightsConfirmed(false);setCompletenessConfirmed(false);setArtworkConfirmed(false);setYoutubeInfo(null);setError("")}}><option value="all">All free sources</option><option value="archive">Internet Archive</option><option value="commons">Wikimedia Commons</option><option value="youtube">Official YouTube embed</option></select></label>
        {provider!=="youtube"&&<form onSubmit={search}><label>Search titles<input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Title or topic" minLength={2} maxLength={100} required/></label><button className="primary-button" disabled={busy||query.trim().length<2}><Search size={15}/>{busy?"Searching...":"Search sources"}</button></form>}
      </div>
      {provider==="youtube"&&<div className="youtube-source-form"><label>YouTube video ID<input value={youtubeId} onChange={event=>{const id=event.target.value.trim();setYoutubeId(id);setYoutubeInfo(null);setYoutubeChannel("");setPosterUrl("");setPreviewPlayed(false);setRightsConfirmed(false);setCompletenessConfirmed(false);setArtworkConfirmed(false);setYoutubeEmbedConfirmed(false)}} placeholder="11-character video ID" maxLength={11}/></label><button className="outline-button" type="button" onClick={()=>void inspectYouTube()} disabled={!youtubeIdValid||busy}>Load video details</button>{youtubeInfo&&<p className="youtube-inspection">Official video metadata: {youtubeInfo.title} · {youtubeInfo.channel} · <a href={youtubeInfo.sourceUrl} target="_blank" rel="noreferrer">Source video</a></p>}</div>}
      {error&&<p className="provider-error" role="alert">{error}</p>}
      {warnings.map(warning=><p className="provider-warning" key={warning} role="status">{warning} Other source results are still available.</p>)}
      {provider==="youtube"?<div className="youtube-preview">{youtubeIdValid?<YouTubePlayback media={youtubeMedia} titleId={0} onProgress={()=>{}} onError={setError} onEnded={()=>{}} onStarted={()=>setPreviewPlayed(true)}/>:<p>Enter a valid video ID to preview the official embed.</p>}</div>
        :results.length>0&&<div className="provider-results">{results.map(candidate=><button type="button" className={`provider-result ${selected?.provider===candidate.provider&&selected.sourceId===candidate.sourceId?"selected":""}`} key={`${candidate.provider}:${candidate.sourceId}`} onClick={()=>choose(candidate)}><img src={candidate.posterUrl} alt=""/><span><strong>{candidate.title}</strong><small>{candidate.year||"Year not listed"}{candidate.duration?` · ${candidate.duration}`:""} · {candidate.provider==="archive"?"Internet Archive":"Wikimedia Commons"}</small><small className={candidate.eligible?"license-allowed":"license-blocked"}>{candidate.licenseName||"No clear license"}{candidate.eligible?" · rights review required":" · not importable"}</small></span><ChevronRight size={17}/></button>)}</div>}
      {provider!=="youtube"&&searchedQuery&&<div className="provider-page-controls"><span>Page {page}{total!==null?` · ${total} provider items`:""} · {results.length} playable candidates{skipped?` · ${skipped} unsupported/duplicate items skipped`:""}{cached?" · cached":""}</span><div><button className="outline-button" onClick={()=>void searchPage(searchedQuery,page,true)} disabled={busy}>Refresh results</button><button className="outline-button" onClick={()=>void searchPage(searchedQuery,Math.max(1,page-1))} disabled={busy||page===1}>Previous</button><button className="outline-button" onClick={()=>void searchPage(searchedQuery,page+1)} disabled={busy||!hasMore}>Next</button></div></div>}
      {provider==="youtube"&&<div className="youtube-metadata"><label>Title<input value={name} onChange={event=>setName(event.target.value)} maxLength={100}/></label><label>Genre<input value={genre} onChange={event=>setGenre(event.target.value)} maxLength={50}/></label><label>Release year<input type="number" value={year} onChange={event=>setYear(event.target.value)} min="1888" max={new Date().getFullYear()+2}/></label><label>Runtime<input value={duration} onChange={event=>setDuration(event.target.value)} placeholder="Optional"/></label><label>Description<textarea value={description} onChange={event=>setDescription(event.target.value)} maxLength={1200}/></label></div>}
    </div>
    {selected&&provider!=="youtube"&&<div className="provider-review">
      <div className="provider-video-preview"><video controls playsInline preload="metadata" src={selected.playbackUrl} onPlaying={()=>setPreviewPlayed(true)} onError={()=>{setPreviewPlayed(false);setError("The provider video failed to play in this browser.")}}/><div><strong>{selected.title}</strong><span>Preview the content before importing.</span></div></div>
      <div className="provider-license"><h3>Source and licensing</h3><p><strong>License:</strong> {selected.licenseName||"Unspecified"}</p><p><strong>License URL:</strong> {selected.licenseUrl?<a href={selected.licenseUrl} target="_blank" rel="noreferrer">{selected.licenseUrl}</a>:"Not supplied"}</p><p><strong>Attribution:</strong> {selected.attribution||"No creator attribution supplied"}</p><a href={selected.sourceUrl} target="_blank" rel="noreferrer">Review provider item<ArrowUpRight size={13}/></a></div>
    </div>}
    {(selected||provider==="youtube")&&<div className="provider-import-fields">
      <label>Import as<select value={kind} onChange={event=>setKind(event.target.value as typeof kind)}><option value="movie">Movie</option><option value="episode">Episode in an existing series</option></select></label>
      {kind==="episode"?<><label>Series<select value={seriesId} onChange={event=>setSeriesId(Number(event.target.value))}><option value={0}>Choose series</option>{series.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Season<select value={seasonId} onChange={event=>setSeasonId(Number(event.target.value))}><option value={0}>Choose season</option>{seasons.map(item=><option key={item.id} value={item.id}>{item.title||`Season ${item.seasonNumber}`}</option>)}</select></label><label>Episode number<input type="number" value={episodeNumber} onChange={event=>setEpisodeNumber(event.target.value)} min="1"/></label></>
        :<><label>Title<input value={name} onChange={event=>setName(event.target.value)} maxLength={100}/></label><label>Genre<input value={genre} onChange={event=>setGenre(event.target.value)} maxLength={50}/></label><label>Release year<input type="number" value={year} onChange={event=>setYear(event.target.value)} min="1888" max={new Date().getFullYear()+2}/></label><label>Runtime<input value={duration} onChange={event=>setDuration(event.target.value)} placeholder="e.g. 1h 30m"/></label><label>Poster URL<input value={posterUrl} onChange={event=>setPosterUrl(event.target.value)} maxLength={500}/></label><label className="provider-description">Description<textarea value={description} onChange={event=>setDescription(event.target.value)} maxLength={1200}/></label></>}
      {kind==="episode"&&<label>Runtime<input value={duration} onChange={event=>setDuration(event.target.value)} placeholder="Optional"/></label>}
      {provider==="youtube"&&<label className="provider-confirm"><input type="checkbox" checked={youtubeEmbedConfirmed} onChange={event=>setYoutubeEmbedConfirmed(event.target.checked)}/><span>I confirmed embedding is enabled and this is the official rights-holder channel.</span></label>}
      {provider!=="youtube"&&<label className="provider-confirm"><input type="checkbox" checked={rightsConfirmed} onChange={event=>setRightsConfirmed(event.target.checked)}/><span>I reviewed this exact item’s license and confirm it permits the intended streaming use.</span></label>}
      {provider==="youtube"&&<label className="provider-confirm"><input type="checkbox" checked={rightsConfirmed} onChange={event=>setRightsConfirmed(event.target.checked)}/><span>I verified the rights-holder authorized this video for embedding in this service.</span></label>}
      <label className="provider-confirm"><input type="checkbox" checked={completenessConfirmed} onChange={event=>setCompletenessConfirmed(event.target.checked)}/><span>I confirmed this is the complete film/episode, not a trailer, clip, or excerpt.</span></label>
      <label className="provider-confirm"><input type="checkbox" checked={artworkConfirmed} onChange={event=>setArtworkConfirmed(event.target.checked)}/><span>I reviewed the poster and confirmed it depicts this title.</span></label>
      <div className="provider-import-footer"><span>{previewPlayed?"Preview started successfully.":"Start playback in the preview to verify availability."} Imported content is always a draft.</span><button className="primary-button" onClick={()=>void importSelected()} disabled={!canImport}><Plus size={15}/>{busy?"Importing...":"Import as draft"}</button></div>
    </div>}
      <div className="recent-imports"><div className="row-header"><div><h2>Recent imports</h2><p>Unverified or unavailable sources stay out of the public catalog.</p></div></div>
        {imports.length?imports.map(item=><div className="recent-import-row" key={`${item.kind}-${item.id}`}><div><strong>{item.name}</strong><small>{item.sourceProvider} · {item.licenseName||"License not listed"} · {item.rightsVerified?"rights reviewed":"rights review required"} · {item.playbackVerified?"playback verified":"playback review required"}</small></div><span className={item.status==="published"?"published":"draft-status"}>{item.status}</span><button className="outline-button" onClick={()=>void refreshSource(item)} disabled={busy}>Refresh source</button><button className="outline-button" onClick={()=>{setReviewing(item);setReviewPlayed(false);setReviewRights(false)}}>Preview &amp; verify</button></div>):<EmptyState title="No provider imports yet" detail="Verified source records will appear here for future checks."/>}
        {reviewing&&<div className="source-review-modal"><div className="source-review-card"><button className="modal-close" onClick={()=>setReviewing(null)} aria-label="Close preview"><X size={18}/></button><span className="eyebrow">SOURCE REVIEW</span><h3>{reviewing.name}</h3>{reviewing.playbackType==="youtube"?<YouTubePlayback media={{playbackUrl:"",playbackType:"youtube",videoId:reviewing.videoId,sourceProvider:"youtube",sourceUrl:reviewing.sourceUrl,licenseName:reviewing.licenseName,licenseUrl:reviewing.licenseUrl,attribution:reviewing.attribution}} titleId={reviewing.id} onProgress={()=>{}} onError={setError} onEnded={()=>{}} onStarted={()=>setReviewPlayed(true)}/>:<video controls playsInline preload="metadata" src={reviewing.playbackUrl} onPlaying={()=>setReviewPlayed(true)} onError={()=>{setReviewPlayed(false);setError("This source could not be played.")}}/>}
          <p><a href={reviewing.sourceUrl} target="_blank" rel="noreferrer">Source item</a> · {reviewing.licenseName} · {reviewing.attribution}</p><label className="provider-confirm"><input type="checkbox" checked={reviewRights} onChange={event=>setReviewRights(event.target.checked)}/><span>I re-reviewed the source rights and confirmed they still permit streaming.</span></label><div className="provider-import-footer"><span>{reviewPlayed?"Preview played.":"Play the video to verify current availability."}</span><button className="primary-button" onClick={()=>void reverify()} disabled={!reviewPlayed||!reviewRights||busy}>Re-verify source</button></div></div></div>}
      </div>
    {!results.length&&!selected&&provider!=="youtube"&&!busy&&<EmptyState title={searchedQuery?"No playable matches":"Search free providers"} detail={searchedQuery?`${skipped} source items were unsupported or duplicates. Try another query, provider, or refresh.`:"Search Internet Archive and Wikimedia Commons together, then review each item before importing."}/>}
  </section>
}
function TitleForm({title,editing,busy,setTitle,close,submit}:{title:Title;editing:boolean;busy:boolean;setTitle:(v:Title)=>void;close:()=>void;submit:(e:React.FormEvent)=>void}){
  const update=(key:keyof Title,value:string|number|boolean)=>setTitle({...title,[key]:value});
  return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&close()}><div className="title-form-modal"><div className="form-modal-head"><div><span className="eyebrow">CONTENT STUDIO</span><h2>{editing?"Edit title":"Add to the library"}</h2></div><button className="modal-close form-close" onClick={close}><X size={19}/></button></div><form onSubmit={submit}><div className="form-grid"><label className="form-wide">Title<input value={title.name} onChange={e=>update("name",e.target.value)} required maxLength={100}/></label><label>Type<select value={title.kind} onChange={e=>update("kind",e.target.value)}><option value="movie">Movie</option><option value="series">Series</option></select></label><label>Release year<input type="number" value={title.year} onChange={e=>update("year",Number(e.target.value))} required/></label><label>Genre<input value={title.genre} onChange={e=>update("genre",e.target.value)} required/></label><label>Rating<select value={title.rating} onChange={e=>update("rating",e.target.value)}>{["G","PG","PG-13","R","TV-Y","TV-PG","TV-14","TV-MA"].map(r=><option key={r}>{r}</option>)}</select></label><label>Runtime<input value={title.duration} onChange={e=>update("duration",e.target.value)} placeholder="Optional"/></label><label className="form-wide">Description<textarea value={title.description} onChange={e=>update("description",e.target.value)} rows={3} required maxLength={1200}/></label><label className="form-wide">Cast and crew<input value={title.castCrew||""} onChange={e=>update("castCrew",e.target.value)} maxLength={600} placeholder="Optional"/></label><label className="form-wide">Poster URL<input value={title.posterUrl} onChange={e=>update("posterUrl",e.target.value)} required/></label><label className="form-wide">Backdrop URL<input value={title.backdropUrl} onChange={e=>update("backdropUrl",e.target.value)} required/></label><label className="form-wide">Trailer URL<input value={title.trailerUrl} onChange={e=>update("trailerUrl",e.target.value)} placeholder="https://..."/></label><label className="form-wide">Playback URL<input value={title.videoUrl} onChange={e=>update("videoUrl",e.target.value)} placeholder="Licensed video URL"/></label><label>Status<select value={title.status} onChange={e=>update("status",e.target.value)}><option value="published">Published</option><option value="draft">Draft</option></select></label><label className="featured-check"><input type="checkbox" checked={title.featured} onChange={e=>update("featured",e.target.checked)}/><span><strong>Featured title</strong><small>Include in homepage rotation.</small></span></label></div><div className="form-footer"><span><Shield size={14}/>Only distribute licensed content.</span><button className="primary-button" disabled={busy}>{editing?"Save changes":"Publish title"}<ArrowRight size={16}/></button></div></form></div></div>
}
function SeriesManager({series,onToast}:{series:Title[];onToast:(v:string)=>void}){
  const [selected,setSelected]=useState<number>(0),[seasons,setSeasons]=useState<Season[]>([]),[season,setSeason]=useState<number>(0),[episodes,setEpisodes]=useState<Episode[]>([]);
  const [seasonForm,setSeasonForm]=useState<Season|null>(null),[episodeForm,setEpisodeForm]=useState<Episode|null>(null),[busy,setBusy]=useState(false);
  useEffect(()=>{if(!selected&&series[0])setSelected(series[0].id)},[series]);
  const loadSeasons=async()=>{if(!selected)return;try{const data=await api<{seasons:Season[]}>(`/api/admin/titles/${selected}/seasons`);setSeasons(data.seasons);if(!data.seasons.some(item=>item.id===season))setSeason(data.seasons[0]?.id??0)}catch(error){onToast(error instanceof Error?error.message:"Unable to load seasons")}};
  const loadEpisodes=async()=>{if(!season){setEpisodes([]);return}try{const data=await api<{episodes:Episode[]}>(`/api/admin/seasons/${season}/episodes`);setEpisodes(data.episodes)}catch(error){onToast(error instanceof Error?error.message:"Unable to load episodes")}};
  useEffect(()=>{void loadSeasons()},[selected]);
  useEffect(()=>{void loadEpisodes()},[season]);
  const saveSeason=async(event:React.FormEvent)=>{
    event.preventDefault();if(!seasonForm||!selected)return;setBusy(true);
    try{await api(`/api/admin/${seasonForm.id?`seasons/${seasonForm.id}`:`titles/${selected}/seasons`}`,{method:seasonForm.id?"PUT":"POST",body:JSON.stringify(seasonForm)});onToast(seasonForm.id?"Season updated":"Season created");setSeasonForm(null);await loadSeasons()}
    catch(error){onToast(error instanceof Error?error.message:"Unable to save season")}finally{setBusy(false)}
  };
  const saveEpisode=async(event:React.FormEvent)=>{
    event.preventDefault();if(!episodeForm||!season)return;setBusy(true);
    try{await api(`/api/admin/${episodeForm.id?`episodes/${episodeForm.id}`:`seasons/${season}/episodes`}`,{method:episodeForm.id?"PUT":"POST",body:JSON.stringify({...episodeForm,releaseDate:episodeForm.releaseDate||""})});onToast(episodeForm.id?"Episode updated":"Episode created as a draft");setEpisodeForm(null);await loadEpisodes()}
    catch(error){onToast(error instanceof Error?error.message:"Unable to save episode")}finally{setBusy(false)}
  };
  return <section className="library-panel series-manager">
    <div className="library-heading"><div><h2>Seasons and episodes</h2><p>Manage metadata, drafts, publishing, and episode sources.</p></div></div>
    <div className="series-controls"><label>Series<select value={selected} onChange={event=>setSelected(Number(event.target.value))}>{series.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      <label>Season<select value={season} onChange={event=>setSeason(Number(event.target.value))}><option value={0}>Select season</option>{seasons.map(item=><option value={item.id} key={item.id}>{item.title||`Season ${item.seasonNumber}`}</option>)}</select></label>
      <button className="outline-button" onClick={()=>setSeasonForm({id:0,seasonNumber:seasons.length+1,title:`Season ${seasons.length+1}`,description:"",artworkUrl:"",releaseYear:new Date().getFullYear()})} disabled={!selected}><Plus size={15}/>Season</button>
      <button className="outline-button" onClick={()=>setEpisodeForm({id:0,episodeNumber:episodes.length+1,title:"",description:"",runtime:"",thumbnailUrl:"",playbackUrl:"",hasPlayback:false,status:"draft",releaseDate:null})} disabled={!season}><Plus size={15}/>Episode</button>
      {seasons.find(item=>item.id===season)&&<button className="outline-button" onClick={()=>setSeasonForm({...seasons.find(item=>item.id===season)!})}>Edit season</button>}
      {seasons.find(item=>item.id===season)&&<button className="outline-button danger-action" onClick={async()=>{const current=seasons.find(item=>item.id===season);if(current&&confirm(`Delete "${current.title||`Season ${current.seasonNumber}`}" and all its episodes?`)){try{await api(`/api/admin/seasons/${current.id}`,{method:"DELETE"});setSeason(0);setSeasons(values=>values.filter(item=>item.id!==current.id));setEpisodes([]);onToast("Season and episodes deleted")}catch(error){onToast(error instanceof Error?error.message:"Unable to delete season")}}}}><Trash2 size={14}/>Delete season</button>}
    </div>
    {season?<div className="episode-table">{episodes.map(ep=><div className="episode-row" key={ep.id}><strong>{ep.episodeNumber}. {ep.title}<small>{ep.sourceProvider?`${ep.sourceProvider} · ${ep.licenseName||"License"} · ${ep.playbackVerified?"playback verified":"unverified"}`:"No verified media source"}</small></strong><span>{ep.runtime||"Runtime unset"}</span><span className={ep.status==="published"?"published":"draft-status"}>{ep.status}</span><button onClick={()=>setEpisodeForm({...ep})} aria-label={`Edit ${ep.title}`}><Settings size={14}/></button><button onClick={async()=>{if(confirm(`Delete episode "${ep.title}"?`)){try{await api(`/api/admin/episodes/${ep.id}`,{method:"DELETE"});setEpisodes(values=>values.filter(item=>item.id!==ep.id));onToast("Episode deleted")}catch(error){onToast(error instanceof Error?error.message:"Unable to delete episode")}}}} aria-label={`Delete ${ep.title}`}><Trash2 size={14}/></button></div>)}{!episodes.length&&<EmptyState title="No episodes" detail="Create or import a licensed episode for this season"/>}</div>:<EmptyState title="Choose a season" detail="Select or create a season to manage episodes"/>}
    {seasonForm&&<div className="modal-backdrop" onMouseDown={event=>event.target===event.currentTarget&&setSeasonForm(null)}><form className="title-form-modal series-edit-form" onSubmit={saveSeason}><button type="button" className="modal-close" onClick={()=>setSeasonForm(null)} aria-label="Close season form"><X size={18}/></button><span className="eyebrow">SERIES STRUCTURE</span><h2>{seasonForm.id?"Edit season":"Create season"}</h2><label>Season number<input type="number" min="1" value={seasonForm.seasonNumber} onChange={event=>setSeasonForm({...seasonForm,seasonNumber:Number(event.target.value)})} required/></label><label>Season title<input value={seasonForm.title} onChange={event=>setSeasonForm({...seasonForm,title:event.target.value})} maxLength={100}/></label><label>Description<textarea value={seasonForm.description} onChange={event=>setSeasonForm({...seasonForm,description:event.target.value})} maxLength={1200}/></label><label>Artwork URL<input value={seasonForm.artworkUrl} onChange={event=>setSeasonForm({...seasonForm,artworkUrl:event.target.value})} maxLength={500}/></label><label>Release year<input type="number" value={seasonForm.releaseYear??""} onChange={event=>setSeasonForm({...seasonForm,releaseYear:event.target.value?Number(event.target.value):null})}/></label><button className="primary-button" disabled={busy}>{busy?"Saving...":"Save season"}</button></form></div>}
    {episodeForm&&<div className="modal-backdrop" onMouseDown={event=>event.target===event.currentTarget&&setEpisodeForm(null)}><form className="title-form-modal series-edit-form" onSubmit={saveEpisode}><button type="button" className="modal-close" onClick={()=>setEpisodeForm(null)} aria-label="Close episode form"><X size={18}/></button><span className="eyebrow">EPISODE CONTENT</span><h2>{episodeForm.id?"Edit episode":"Create episode"}</h2><label>Episode number<input type="number" min="1" value={episodeForm.episodeNumber} onChange={event=>setEpisodeForm({...episodeForm,episodeNumber:Number(event.target.value)})} required/></label><label>Title<input value={episodeForm.title} onChange={event=>setEpisodeForm({...episodeForm,title:event.target.value})} required maxLength={100}/></label><label>Description<textarea value={episodeForm.description} onChange={event=>setEpisodeForm({...episodeForm,description:event.target.value})} maxLength={1200}/></label><label>Runtime<input value={episodeForm.runtime} onChange={event=>setEpisodeForm({...episodeForm,runtime:event.target.value})} maxLength={30}/></label><label>Thumbnail URL<input value={episodeForm.thumbnailUrl} onChange={event=>setEpisodeForm({...episodeForm,thumbnailUrl:event.target.value})} maxLength={500}/></label><label>Playback URL<input value={episodeForm.playbackUrl||""} onChange={event=>setEpisodeForm({...episodeForm,playbackUrl:event.target.value})} readOnly={Boolean(episodeForm.sourceProvider)} placeholder="Import from a verified provider"/></label><label>Status<select value={episodeForm.status} onChange={event=>setEpisodeForm({...episodeForm,status:event.target.value as "draft"|"published"})}><option value="draft">Draft</option><option value="published" disabled={!episodeForm.sourceProvider||!episodeForm.rightsVerified||!episodeForm.playbackVerified}>Published</option></select></label>{episodeForm.sourceProvider&&<p className="media-credit">Source: {episodeForm.sourceProvider} · {episodeForm.licenseName} · {episodeForm.attribution}</p>}<button className="primary-button" disabled={busy}>{busy?"Saving...":"Save episode"}</button></form></div>}
  </section>
}

function SkeletonHero(){return <div className="skeleton-hero"/>}
function EmptyState({title,detail}:{title:string;detail:string}){return <div className="empty-state"><span className="empty-mark"><Bookmark size={21}/></span><h2>{title}</h2><p>{detail}</p></div>}
function NotFound(){return <main className="not-found"><span className="eyebrow">404 · LUMEN</span><h1>This scene isn’t here.</h1><p>The title or page may have moved.</p><Link className="primary-button" to="/">Return home<ArrowRight size={16}/></Link></main>}
function Footer(){return <footer className="footer"><Link className="footer-brand" to="/"><span className="brand-mark"><span/></span><span>lumen</span></Link><span>Movies and series worth watching.</span><div>© 2026 Lumen</div></footer>}
