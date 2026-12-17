import { useCallback, useEffect, useRef, useState } from "react";
import "./styles/games.css";
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, Check, ChevronDown, ChevronLeft, ChevronRight, Clapperboard, CreditCard, Crown, Film, Info, BookOpen, LogOut, Menu, Play, Plus, Search, Settings, Shield, Trash2, Tv, UserRound, X } from "lucide-react";
import AdminDashboard from "./AdminDashboard";
import UploadsPage from "./UploadsPage";
import MusicPage from "./MusicPage";
import GamesPage from "./GamesPage";
import { api } from "./api";
import { MessagesPage, WatchTogetherPage, WatchPartyRoom } from "./SocialPages";

type User={id:number;name:string;email:string;role:"member"|"admin";displayName:string;username:string;avatar:string;disabled:number};
type PublicProfile={id:number;displayName:string;avatar:string;bio:string;status:string;joinedAt:string};
type ProfileBadge={id:string;name:string;description:string;category:string;earned:boolean;progress:number;target:number};
type Title={id:number;slug:string;name:string;kind:"movie"|"series";year:number;genre:string;rating:string;duration:string;description:string;posterUrl:string;backdropUrl:string;trailerUrl:string;videoUrl:string;hasPlayback?:boolean;featured:boolean;status:"draft"|"published";inWatchlist?:boolean;createdAt?:string;episodeId?:number;progressSeconds?:number;durationSeconds?:number;sourceProvider?:string;sourceUrl?:string;licenseName?:string;licenseUrl?:string;attribution?:string;castCrew?:string;rightsVerified?:number;playbackVerified?:number};
type Season={id:number;seasonNumber:number;title:string;description:string;artworkUrl:string;releaseYear:number|null};
type Episode={id:number;episodeNumber:number;title:string;description:string;runtime:string;thumbnailUrl:string;playbackUrl?:string;hasPlayback:boolean;status:"draft"|"published";releaseDate:string|null;sourceProvider?:string;sourceUrl?:string;licenseName?:string;licenseUrl?:string;attribution?:string;rightsVerified?:number;playbackVerified?:number};
type Playback={playbackUrl:string;playbackType:"file"|"hls";sourceProvider:string;sourceUrl:string;licenseName:string;licenseUrl:string;attribution:string};

type SessionStatus="checking"|"ready"|"unavailable";
function LumenStarMark({className="brand-mark-image"}:{className?:string}){
  return <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <path d="M20 3.5C21.15 14.35 25.65 18.85 36.5 20C25.65 21.15 21.15 25.65 20 36.5C18.85 25.65 14.35 21.15 3.5 20C14.35 18.85 18.85 14.35 20 3.5Z" fill="#f8fafc"/>
    <path d="M20 3.5C21.15 14.35 25.65 18.85 36.5 20L20 20Z" fill="#ffffff" opacity="0.9"/>
    <path d="M20 20L3.5 20C14.35 21.15 18.85 25.65 20 36.5Z" fill="#94a3b8" opacity="0.22"/>
  </svg>;
}
function useLoadUser(){
  const [user,setUser]=useState<User|null>(null);
  const [sessionStatus,setSessionStatus]=useState<SessionStatus>("checking");
  const checkSession=useCallback(async()=>{
    setSessionStatus("checking");
    try {
      const data=await api<{user:User|null}>("/api/me");
      setUser(data.user);
      setSessionStatus("ready");
    } catch {
      // A failed request is not proof that the visitor is signed out.
      // Keep protected routes in place rather than bouncing to /login.
      setSessionStatus("unavailable");
    }
  },[]);
  useEffect(()=>{void checkSession();},[checkSession]);
  return {user,setUser,sessionStatus,retrySession:checkSession} as const;
}

export default function App(){return <BrowserRouter><AppRoutes/></BrowserRouter>}
function AppRoutes(){
  const {user,setUser,sessionStatus,retrySession}=useLoadUser();
  const [titles,setTitles]=useState<Title[]>([]),[toast,setToast]=useState(""),[authOpen,setAuthOpen]=useState(false),[authMode,setAuthMode]=useState<"login"|"register">("login"),[mobile,setMobile]=useState(false),[messagesOpen,setMessagesOpen]=useState(false),[switchAccountsOpen,setSwitchAccountsOpen]=useState(false);
  const [developmentNoticeOpen,setDevelopmentNoticeOpen]=useState(false);
  useEffect(()=>{delete document.documentElement.dataset.theme;delete document.documentElement.dataset.ambience;try{localStorage.removeItem("lumen-theme");localStorage.removeItem("lumen-ambience")}catch{}},[]);
  useEffect(()=>{try{if(!sessionStorage.getItem("lumen-development-notice-dismissed"))setDevelopmentNoticeOpen(true)}catch{setDevelopmentNoticeOpen(true)}},[]);
  const dismissDevelopmentNotice=()=>{try{sessionStorage.setItem("lumen-development-notice-dismissed","1")}catch{}setDevelopmentNoticeOpen(false)};
  const loadTitles=async()=>{const data=await api<{titles:Title[]}>("/api/titles?limit=100");setTitles(data.titles)};
  useEffect(()=>{void loadTitles().catch(error=>setToast(error instanceof Error?error.message:"Unable to load the catalog"))},[user]);
  useEffect(()=>{if(toast){const t=setTimeout(()=>setToast(""),3500);return()=>clearTimeout(t)}},[toast]);
  const toggleList=async(title:Title):Promise<boolean>=>{
    if(!user){setAuthOpen(true);return false}
    try{await api(`/api/watchlist/${title.id}`,{method:title.inWatchlist?"DELETE":"POST"});setTitles(v=>v.map(t=>t.id===title.id?{...t,inWatchlist:!t.inWatchlist}:t));setToast(title.inWatchlist?"Removed from My List":"Added to My List")}
    catch(error){setToast(error instanceof Error?error.message:"Unable to update My List");return false}
    return true;
  };
  const signOut=async(redirectTo="/")=>{await api("/api/auth/logout",{method:"POST"}).catch(()=>{});setUser(null);setToast("Signed out");window.location.href=redirectTo};
  return <div className="app-shell">
    <Header user={user} onAuth={()=>setAuthOpen(true)} onSwitchAccounts={()=>setSwitchAccountsOpen(true)} onSignOut={signOut} onOpenMessages={()=>setMessagesOpen(true)} mobile={mobile} setMobile={setMobile}/>
    {sessionStatus==="checking" ? <main className="session-check-screen" aria-live="polite"><div className="session-check-mark"><LumenStarMark/></div><p>Restoring your Lumen session…</p></main> : sessionStatus==="unavailable" ? <main className="session-check-screen" aria-live="polite"><div className="session-check-mark"><LumenStarMark/></div><h1>We couldn't check your session</h1><p>Your page hasn't been redirected or signed out. Check your connection and try again.</p><button className="primary-button" type="button" onClick={()=>void retrySession()}>Try again</button></main> : <Routes>
      <Route path="/" element={<Home titles={titles} user={user} onToggle={toggleList}/>}/>
      <Route path="/movies" element={<Catalog kind="movie" titles={titles} onToggle={toggleList}/>}/>
      <Route path="/series" element={<Catalog kind="series" titles={titles} onToggle={toggleList}/>}/>
      <Route path="/anime" element={<Catalog kind="anime" titles={titles} onToggle={toggleList}/>}/>
      <Route path="/manga" element={<MangaLibraryPage/>}/>
       <Route path="/manga/:slug" element={<VisualEditionInfoPage collection="manga"/>}/>
       <Route path="/books" element={<BooksLibraryPage/>}/>
       <Route path="/books/:slug" element={<BookInfoPage/>}/>
       <Route path="/read/:slug" element={<WizardReader/>}/>
       <Route path="/comic/:slug" element={<VisualReader collection="comics"/>}/>
       <Route path="/manga/read/:slug" element={<VisualReader collection="manga"/>}/>
        <Route path="/comics" element={<ComicsLibraryPage/>}/>
       <Route path="/comics/:slug" element={<VisualEditionInfoPage collection="comics"/>}/>
       <Route path="/audiobooks" element={<MediaLibraryLanding type="audiobooks"/>}/>
       <Route path="/podcasts" element={<MediaLibraryLanding type="podcasts"/>}/>
      <Route path="/music" element={<MusicPage user={user}/>}/>
      <Route path="/play" element={<GamesPage/>}/>
      <Route path="/games" element={<Navigate to="/play" replace/>}/>
      <Route path="/discord" element={<DiscordPage/>}/>
      <Route path="/products" element={<ProductsPage/>}/>
      <Route path="/get-support" element={<GetSupportPage/>}/>
      <Route path="/about" element={<AboutPage/>}/>
      <Route path="/updates" element={<UpdatesPage/>}/>
      <Route path="/blogs" element={<BlogsPage/>}/>
      <Route path="/blogs/:slug" element={<BlogArticlePage/>}/>
      <Route path="/contact" element={<ContactPage/>}/>
      <Route path="/legal/terms" element={<LegalPage type="terms"/>}/>
      <Route path="/legal/privacy" element={<LegalPage type="privacy"/>}/>
      <Route path="/legal/copyright" element={<LegalPage type="copyright"/>}/>
      <Route path="/wrapped" element={<WrappedPage/>}/>
      <Route path="/messages" element={user?<MessagesPage userId={user.id}/>:<Navigate to="/login"/>}/>
      <Route path="/watch-together" element={user?<WatchTogetherPage/>:<Navigate to="/login"/>}/>
      <Route path="/watch-together/:code" element={user?<WatchPartyRoom userId={user.id}/>:<Navigate to="/login"/>}/>
      <Route path="/group-buy" element={user?<GroupBuyPage/>:<Navigate to="/login"/>}/>
      <Route path="/list" element={user?<Catalog kind="watchlist" titles={titles.filter(t=>t.inWatchlist)} onToggle={toggleList}/>:<Navigate to="/login"/>}/>
      <Route path="/profile/:id" element={user?<ProfileView currentUser={user} onToast={setToast}/>:<Navigate to="/login"/>}/>
      <Route path="/account/*" element={user?<Account user={user} setUser={setUser} onToast={setToast} onSignOut={signOut}/>:<Navigate to="/login"/>}/>
      <Route path="/login" element={<AuthPage mode="login" setUser={setUser} onToast={setToast}/>}/>
      <Route path="/register" element={<AuthPage mode="register" setUser={setUser} onToast={setToast}/>}/>
      <Route path="/title/:slug/episode/:episodeId" element={<EpisodeDetail onToggle={toggleList}/>}/>
      <Route path="/title/:slug" element={<TitleDetail user={user} onToggle={toggleList} onToast={setToast}/>}/>
      <Route path="/play/:slug" element={user?<PlayerPage/>:<Navigate to="/login"/>}/>
      <Route path="/admin" element={user?.role==="admin"?<AdminDashboard currentUserId={user.id} onToast={setToast}/>:<Navigate to={user?"/uploads":"/login"} replace/>}/>
      <Route path="/studio/*" element={user?(user.role==="admin"?<Studio onToast={setToast} onUpdated={loadTitles}/>:<Navigate to="/uploads" replace/>):<Navigate to="/login"/>}/>
      <Route path="/uploads/*" element={user?<UploadsPage onToast={setToast}/>:<Navigate to="/login"/>}/>
      <Route path="/library/*" element={<Navigate to={user?(user.role==="admin"?"/studio":"/uploads"):"/login"} replace/>}/>
      <Route path="/creator-studio/*" element={<Navigate to={user?(user.role==="admin"?"/studio":"/uploads"):"/login"} replace/>}/>
      <Route path="*" element={<NotFound/>}/>
    </Routes>}
    <Footer user={user}/>
    {messagesOpen&&user&&<div className="messages-drawer-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setMessagesOpen(false)}}><aside className="messages-drawer" role="dialog" aria-modal="false" aria-label="Lumen communications"><MessagesPage userId={user.id} drawer onClose={()=>setMessagesOpen(false)}/><Link className="messages-full-page-link" to="/messages" onClick={()=>setMessagesOpen(false)}>Open full Messages page <ArrowUpRight size={14}/></Link></aside></div>}
    {switchAccountsOpen&&<SwitchAccountsModal activeUser={user} onClose={()=>setSwitchAccountsOpen(false)} onSwitch={u=>{setUser(u);setSwitchAccountsOpen(false);window.location.href="/"}} onAddAccount={()=>{setSwitchAccountsOpen(false);setAuthMode("login");setAuthOpen(true)}} onToast={setToast}/>}{authOpen&&<AuthModal mode={authMode} setMode={setAuthMode} close={()=>setAuthOpen(false)} setUser={setUser} onToast={setToast}/>}
    {developmentNoticeOpen&&<div className="development-notice-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)dismissDevelopmentNotice()}}><section className="development-notice" role="dialog" aria-modal="true" aria-labelledby="development-notice-title" aria-describedby="development-notice-intro"><button className="development-notice-close" type="button" aria-label="Close development notice" onClick={dismissDevelopmentNotice}><X size={19}/></button><div className="development-notice-brand"><span className="development-notice-mark"><LumenStarMark/></span><span>LUMEN <i>PROTOTYPE NOTICE</i></span></div><div className="development-notice-status"><span className="development-notice-status-dot"/> IN ACTIVE DEVELOPMENT</div><h1 id="development-notice-title">Lumen is still being built.</h1><p className="development-notice-intro" id="development-notice-intro">Welcome to the Lumen prototype. We want to be transparent about the current state of the platform before you explore.</p><div className="development-notice-sections"><article><span className="development-notice-number">01</span><div><h2>Expect bugs and interruptions</h2><p>Some features are incomplete or unreliable. You may encounter errors, slow loading, failed uploads, unavailable pages, or unexpected behaviour while we work through technical and infrastructure limitations.</p></div></article><article><span className="development-notice-number">02</span><div><h2>A hosting migration is planned</h2><p>Our current hosting setup is reaching its limits, particularly around memory, storage, and handling larger files. We are preparing a migration to more suitable infrastructure to improve stability and give Lumen room to grow. During this process, temporary downtime or service interruptions may occur.</p></div></article><article><span className="development-notice-number">03</span><div><h2>Underfunded and not production-ready</h2><p>Lumen is being developed with very limited resources and funding. It is an early prototype, not a fully supported production release. Features, data, and availability may change as development continues. Please keep separate copies of any important files you upload.</p></div></article></div><div className="development-notice-footer"><p>Thank you for trying Lumen and being patient while we build it.</p><button type="button" onClick={dismissDevelopmentNotice}>I understand — enter Lumen <ArrowRight size={16}/></button></div></section></div>}
    {toast&&<div className="toast"><span className="toast-check"><Check size={14}/></span>{toast}</div>}
  </div>
}

function Header({user,onAuth,onSwitchAccounts,onSignOut,onOpenMessages,mobile,setMobile}:{user:User|null;onAuth:()=>void;onSwitchAccounts:()=>void;onSignOut:(redirectTo?:string)=>void;onOpenMessages:()=>void;mobile:boolean;setMobile:(v:boolean)=>void}){
  const [search,setSearch]=useState(""),[profileOpen,setProfileOpen]=useState(false),[notificationOpen,setNotificationOpen]=useState(false),[notificationTab,setNotificationTab]=useState<"notifications"|"alerts">("notifications"),[shareRequests,setShareRequests]=useState<any[]>([]),[shareBusy,setShareBusy]=useState<number|null>(null),[openNavMenu,setOpenNavMenu]=useState<string|null>(null),navigate=useNavigate(),location=useLocation();
  const loadShareRequests=useCallback(async()=>{try{const data=await api<{items:any[]}>("/api/book-shares/inbox");setShareRequests(data.items||[])}catch{}},[]);
  useEffect(()=>{if(notificationOpen&&user)void loadShareRequests()},[notificationOpen,user,loadShareRequests]);
  const respondToShare=async(id:number,decision:"accept"|"decline")=>{setShareBusy(id);try{await api("/api/book-shares/"+id,{method:"PATCH",body:JSON.stringify({decision})});await loadShareRequests()}catch(error){window.alert(error instanceof Error?error.message:"Unable to respond to this share.")}finally{setShareBusy(null)}};
  const navRef=useRef<HTMLElement|null>(null);
  useEffect(()=>{setMobile(false);setProfileOpen(false);setNotificationOpen(false);setOpenNavMenu(null)},[location.pathname]);
  useEffect(()=>{if(!openNavMenu)return;const onPointerDown=(event:PointerEvent)=>{if(!navRef.current?.contains(event.target as Node))setOpenNavMenu(null)};const onKeyDown=(event:KeyboardEvent)=>{if(event.key==="Escape")setOpenNavMenu(null)};document.addEventListener("pointerdown",onPointerDown);document.addEventListener("keydown",onKeyDown);return()=>{document.removeEventListener("pointerdown",onPointerDown);document.removeEventListener("keydown",onKeyDown)}},[openNavMenu]);
  const submit=(e:React.FormEvent)=>{e.preventDefault();navigate(search.trim()?"/?q="+encodeURIComponent(search.trim()):"/");setMobile(false)};
  return <header className={"topbar "+(location.pathname.startsWith("/blogs/")||location.pathname.startsWith("/comic/")||location.pathname.startsWith("/manga/read/")?"topbar-page-flow":"")}>
    <Link className="brand" to="/" aria-label="Lumen home"><LumenStarMark/><span className="brand-word">lumen</span></Link>
    <nav ref={navRef} id="primary-navigation" className={"main-nav "+(mobile?"mobile-open":"")} aria-label="Main navigation" onMouseLeave={()=>setOpenNavMenu(null)}>
      <NavLink className={({isActive})=>isActive?"nav-link selected":"nav-link"} to="/" end onClick={()=>setMobile(false)}>Home</NavLink>
      <div className={"nav-group "+(openNavMenu==="watch"?"open":"")} onMouseEnter={()=>{if(openNavMenu!==null&&openNavMenu!=="watch")setOpenNavMenu("watch")}}>
        <button type="button" className={"nav-link nav-group-trigger "+(["/movies","/series","/anime"].includes(location.pathname)?"selected":"")} aria-expanded={openNavMenu==="watch"} onClick={()=>setOpenNavMenu(v=>v==="watch"?null:"watch")}>Watch <ChevronDown size={13}/></button>
        <div className="nav-dropdown">
          <span className="nav-dropdown-heading">WATCH</span>
          <NavLink className={({isActive})=>isActive?"nav-dropdown-link active":"nav-dropdown-link"} to="/movies" onClick={()=>{setOpenNavMenu(null);setMobile(false)}}>Movies</NavLink>
          <NavLink className={({isActive})=>isActive?"nav-dropdown-link active":"nav-dropdown-link"} to="/series" onClick={()=>{setOpenNavMenu(null);setMobile(false)}}>Series</NavLink>
          <NavLink className={({isActive})=>isActive?"nav-dropdown-link active":"nav-dropdown-link"} to="/anime" onClick={()=>{setOpenNavMenu(null);setMobile(false)}}>Anime</NavLink>
        </div>
      </div>
      <div className={"nav-group "+(openNavMenu==="read"?"open":"")} onMouseEnter={()=>{if(openNavMenu!==null&&openNavMenu!=="read")setOpenNavMenu("read")}}>
        <button type="button" className={"nav-link nav-group-trigger "+(["/books","/comics","/manga"].includes(location.pathname)?"selected":"")} aria-expanded={openNavMenu==="read"} onClick={()=>setOpenNavMenu(v=>v==="read"?null:"read")}>Read <ChevronDown size={13}/></button>
        <div className="nav-dropdown">
          <span className="nav-dropdown-heading">READ</span>
          <NavLink className={({isActive})=>isActive?"nav-dropdown-link active":"nav-dropdown-link"} to="/books" onClick={()=>{setOpenNavMenu(null);setMobile(false)}}>Books</NavLink>
          <NavLink className={({isActive})=>isActive?"nav-dropdown-link active":"nav-dropdown-link"} to="/comics" onClick={()=>{setOpenNavMenu(null);setMobile(false)}}>Comics</NavLink>
          <NavLink className={({isActive})=>isActive?"nav-dropdown-link active":"nav-dropdown-link"} to="/manga" onClick={()=>{setOpenNavMenu(null);setMobile(false)}}>Manga</NavLink>
        </div>
      </div>
      <div className={"nav-group "+(openNavMenu==="listen"?"open":"")} onMouseEnter={()=>{if(openNavMenu!==null&&openNavMenu!=="listen")setOpenNavMenu("listen")}}>
        <button type="button" className={"nav-link nav-group-trigger "+(["/music","/podcasts","/audiobooks"].includes(location.pathname)?"selected":"")} aria-expanded={openNavMenu==="listen"} onClick={()=>setOpenNavMenu(v=>v==="listen"?null:"listen")}>Listen <ChevronDown size={13}/></button>
        <div className="nav-dropdown">
          <span className="nav-dropdown-heading">LISTEN</span>
          <NavLink className={({isActive})=>isActive?"nav-dropdown-link active":"nav-dropdown-link"} to="/music" onClick={()=>{setOpenNavMenu(null);setMobile(false)}}>Music</NavLink>
          <NavLink className={({isActive})=>isActive?"nav-dropdown-link active":"nav-dropdown-link"} to="/podcasts" onClick={()=>{setOpenNavMenu(null);setMobile(false)}}>Podcasts</NavLink>
           <NavLink className={({isActive})=>isActive?"nav-dropdown-link active":"nav-dropdown-link"} to="/audiobooks" onClick={()=>{setOpenNavMenu(null);setMobile(false)}}>Audiobooks</NavLink>
        </div>
      </div>
      <NavLink className={({isActive})=>isActive?"nav-link selected":"nav-link"} to="/games" onClick={()=>setMobile(false)}>Play</NavLink>
      <NavLink className={({isActive})=>isActive?"nav-link selected":"nav-link"} to="/list" onClick={()=>setMobile(false)}>My List</NavLink>
      {user&&<NavLink className={({isActive})=>isActive?"nav-link selected mobile-account-link":"nav-link mobile-account-link"} to="/account" onClick={()=>setMobile(false)}><Settings size={14}/>Account settings</NavLink>}
    </nav>
    <div className="top-actions">
      <form className="search-box" onSubmit={submit}><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Titles, genres..." aria-label="Search titles"/>{search&&<button type="button" className="icon-button clear-search" onClick={()=>setSearch("")} aria-label="Clear search"><X size={14}/></button>}</form>
      {user&&<div className="notification-menu-wrap">
        <button className="notification-button" type="button" aria-label="Open notifications" aria-expanded={notificationOpen} onClick={()=>{setNotificationOpen(v=>!v);setProfileOpen(false)}}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg></button>
        {notificationOpen&&<div className="notification-dropdown" role="dialog" aria-label="Notifications">
          <div className="notification-tabs" role="tablist" aria-label="Notification type">
            <button type="button" role="tab" aria-selected={notificationTab==="notifications"} className={notificationTab==="notifications"?"active":""} onClick={()=>setNotificationTab("notifications")}>Notifications</button>
            <button type="button" role="tab" aria-selected={notificationTab==="alerts"} className={notificationTab==="alerts"?"active":""} onClick={()=>setNotificationTab("alerts")}>Alerts</button>
          </div>
          {notificationTab==="notifications"?<div className="notification-share-list">{shareRequests.length?shareRequests.map(request=><article className="notification-share-request" key={request.id}><div className={"notification-share-avatar public-avatar-"+(request.senderAvatar||"spark")} aria-hidden="true"><span>{String(request.senderName||"L").trim().charAt(0).toUpperCase()}</span></div><div className="notification-share-copy"><strong><span className="notification-share-username">{request.senderUsername||"A Lumen member"}</span> wants to share an item with you</strong><p>Would you like to add this to your library?</p><span className="notification-share-item">{request.title}</span></div><div className="notification-share-actions"><button type="button" aria-label="Decline share" disabled={shareBusy===request.id} onClick={()=>void respondToShare(request.id,"decline")}><X size={17}/></button><button type="button" aria-label="Accept share" disabled={shareBusy===request.id} onClick={()=>void respondToShare(request.id,"accept")}><Check size={17}/></button></div></article>):<div className="notification-empty">No notifications yet.</div>}</div>:<div className="notification-empty">No alerts right now.</div>}
        </div>}
      </div>}      {user?<div className="profile-menu-wrap">
        <button className="profile-button" type="button" aria-label="Open account menu" aria-expanded={profileOpen} onClick={()=>setProfileOpen(v=>!v)}><span className="avatar-level-ring" title="Level progress"><svg viewBox="0 0 44 44" aria-hidden="true"><circle className="avatar-level-track" cx="22" cy="22" r="19" pathLength="100"/><circle className="avatar-level-progress" cx="22" cy="22" r="19" pathLength="100" strokeDasharray="0 100"/></svg><span className="avatar">{user.avatar==="spark"?"L":user.displayName.charAt(0).toUpperCase()}</span></span><ChevronDown size={14}/></button>
        {profileOpen&&<div className="profile-dropdown"><div className="profile-dropdown-user"><strong>{user.displayName}</strong><span>{user.email}</span></div><Link className="profile-dropdown-link" to={"/profile/"+user.id} onClick={()=>setProfileOpen(false)}><UserRound size={15}/>View profile</Link><Link className="profile-dropdown-link" to="/account/overview" onClick={()=>setProfileOpen(false)}><Settings size={15}/>Account settings</Link><Link className="profile-dropdown-link" to="/uploads" onClick={()=>setProfileOpen(false)}><Film size={15}/>My Uploads</Link><button className="profile-dropdown-link" type="button" onClick={()=>{setProfileOpen(false);onOpenMessages()}}><UserRound size={15}/>Messages</button><Link className="profile-dropdown-link" to="/watch-together" onClick={()=>setProfileOpen(false)}><Tv size={15}/>Watch Together</Link><Link className="profile-dropdown-link" to="/group-buy" onClick={()=>setProfileOpen(false)}><CreditCard size={15}/>Group buy</Link><div className="profile-dropdown-actions"><button type="button" onClick={()=>{setProfileOpen(false);onSignOut()}}><LogOut size={15}/>Sign out</button><button type="button" onClick={()=>{setProfileOpen(false);onSwitchAccounts()}}><UserRound size={15}/>Switch accounts</button></div></div>}
      </div>:<button className="sign-in" onClick={onAuth}>Sign in</button>}
      <button className="mobile-toggle icon-button" type="button" onClick={()=>setMobile(!mobile)} aria-label={mobile?"Close navigation menu":"Open navigation menu"} aria-expanded={mobile} aria-controls="primary-navigation">{mobile?<X size={20}/>:<Menu size={20}/>}</button>
    </div>
  </header>
}
function Home({titles,user,onToggle}:{titles:Title[];user:User|null;onToggle:(t:Title)=>Promise<boolean>}){
  const location=useLocation(),params=new URLSearchParams(location.search),rawQuery=params.get("q")?.trim()??"";
  const [featuredIndex,setFeaturedIndex]=useState(0);
  const [searchResults,setSearchResults]=useState<Title[]>([]),[searchPage,setSearchPage]=useState({page:1,pages:1,total:0}),[searchLoading,setSearchLoading]=useState(false),[searchError,setSearchError]=useState(""),[loadingMore,setLoadingMore]=useState(false);
  useEffect(()=>{
    if(!rawQuery){setSearchResults([]);setSearchError("");setSearchPage({page:1,pages:1,total:0});return}
    let active=true;const timer=window.setTimeout(()=>{
      setSearchLoading(true);setSearchError("");
      api<{titles:Title[];page:number;pages:number;total:number}>("/api/titles?q="+encodeURIComponent(rawQuery)+"&page=1&limit=24")
        .then(data=>{if(active){setSearchResults(data.titles);setSearchPage({page:data.page,pages:data.pages,total:data.total})}})
        .catch(error=>{if(active){setSearchResults([]);setSearchError(error instanceof Error?error.message:"Search is temporarily unavailable")}})
        .finally(()=>{if(active)setSearchLoading(false)});
    },180);
    return()=>{active=false;window.clearTimeout(timer)};
  },[rawQuery]);
  const loadMoreSearch=async()=>{
    setLoadingMore(true);
    try{const next=searchPage.page+1,data=await api<{titles:Title[];page:number;pages:number;total:number}>("/api/titles?q="+encodeURIComponent(rawQuery)+"&page="+next+"&limit=24");setSearchResults(rows=>[...rows,...data.titles]);setSearchPage({page:data.page,pages:data.pages,total:data.total})}
    catch(error){setSearchError(error instanceof Error?error.message:"Search is temporarily unavailable")}
    finally{setLoadingMore(false)}
  };
  const feature=titles.filter(t=>t.featured),hero=feature[featuredIndex%Math.max(feature.length,1)]??titles[0];
  if(!titles.length)return <main className="catalog-page"><SkeletonHero/><EmptyState title="Your personal library starts here" detail="The Lumen team is preparing the first titles for this library. Check back soon."/><div className="empty-catalog-action"><Link className="primary-button" to={user?"/uploads":"/login"}>{user?"My Uploads":"Sign in"} <ArrowUpRight size={15}/></Link></div></main>;
  if(rawQuery)return <main className="catalog-page"><div className="catalog-heading"><div><span className="eyebrow">DISCOVER</span><h1>Search results</h1><p>Search for "{rawQuery}"</p></div></div>{searchError?<p className="provider-error" role="alert">{searchError}</p>:searchLoading?<div className="poster-grid">{[1,2,3,4,5,6].map(i=><div className="skeleton-card" key={i}/>)}</div>:searchResults.length?<><div className="poster-grid">{searchResults.map(t=><PosterCard key={t.id} title={t} onToggle={onToggle}/>)}</div>{searchPage.page<searchPage.pages&&<button className="outline-button load-more" onClick={()=>void loadMoreSearch()} disabled={loadingMore}>{loadingMore?"Loading...":"Load more titles"}</button>}</>:<EmptyState title="No titles found" detail="Try another title, genre, or keyword"/>}</main>;
  return <>
    {hero&&<Hero title={hero} onToggle={onToggle} onPrevious={()=>setFeaturedIndex(v=>v<=0?feature.length-1:v-1)} onNext={()=>setFeaturedIndex(v=>(v+1)%feature.length)} index={feature.length>1?featuredIndex%feature.length:-1}/>}
    <main className="home-content">
      <section className="anime-home-spotlight"><div><span className="eyebrow">FEATURED COLLECTION</span><h2>Anime, ready to watch.</h2><p>Your personal anime library, played directly inside Lumen.</p><Link className="primary-button" to="/anime">Explore anime <ArrowUpRight size={15}/></Link></div><span className="anime-spotlight-mark">LUMEN</span></section>
      <ContentRow title="Anime in Lumen" subtitle="Official series and verified episodes" titles={titles.filter(t=>t.kind==="series"&&t.genre.toLowerCase().includes("anime"))} onToggle={onToggle} more="/anime"/>
      <ContentRow title="Recently Added" subtitle="Newly verified titles in the Lumen library" titles={titles.slice(0,12)} onToggle={onToggle}/>
      {user&&<ContentRow title="My List" subtitle="Saved for whenever you're ready" titles={titles.filter(t=>t.inWatchlist)} onToggle={onToggle} more="/list"/>}
    </main>
  </>
}function Hero({title,onToggle,onPrevious,onNext,index}:{title:Title;onToggle:(t:Title)=>Promise<boolean>;onPrevious:()=>void;onNext:()=>void;index:number}){
  const navigate=useNavigate();
  return <section className="hero" style={{backgroundImage:`linear-gradient(90deg,#05070b 0%,rgba(5,7,11,.88) 28%,rgba(5,7,11,.32) 60%,rgba(5,7,11,.06) 100%),linear-gradient(0deg,#05070b 0%,rgba(5,7,11,.45) 18%,transparent 48%),url("${title.backdropUrl}")`}}>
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
  return <article className="poster-card"><Link className="poster-art" to={`/title/${title.slug}`} style={{backgroundImage:`linear-gradient(0deg,rgba(5,7,10,.88),transparent 58%),url("${title.posterUrl}")`}} aria-label={`View ${title.name}`}><span className="poster-type">{title.kind==="movie"?<Film size={11}/>:<Tv size={11}/>} {title.kind}</span><span className="poster-info"><span>{title.name}</span><small>{title.year&&`${title.year} · `}{title.genre}</small></span><span className="poster-play"><ArrowUpRight size={18}/></span></Link>{playUrl&&<Link className="poster-resume" to={playUrl}><Play size={13} fill="currentColor"/><span>{title.episodeId?"Resume episode":"Watch now"}</span><ArrowRight size={14}/></Link>}<button className={`poster-save ${title.inWatchlist?"saved":""}`} onClick={()=>onToggle(title)} aria-label={title.inWatchlist?"Remove from My List":"Add to My List"}>{title.inWatchlist?<Check size={15}/>:<Plus size={15}/>}</button></article>
}
function Catalog({kind,titles,onToggle}:{kind:"movie"|"series"|"anime"|"manga"|"watchlist";titles:Title[];onToggle:(t:Title)=>Promise<boolean>}){
  const [query,setQuery]=useState(""),[genre,setGenre]=useState(kind==="anime"?"Anime":kind==="manga"?"Manga":""),[sort,setSort]=useState("newest"),[loading,setLoading]=useState(kind==="watchlist"),[rows,setRows]=useState<Title[]>(kind==="watchlist"?[]:titles),[total,setTotal]=useState(kind==="watchlist"?0:titles.length),[page,setPage]=useState(1),[pages,setPages]=useState(1),[error,setError]=useState(""),[genres,setGenres]=useState<string[]>([]);
  useEffect(()=>{if(kind==="watchlist")return;if(kind==="anime"){setGenres(["Anime"]);setGenre("Anime");return}if(kind==="manga"){setGenres(["Manga"]);setGenre("Manga");return}api<{genres:string[]}>("/api/genres").then(data=>setGenres(data.genres)).catch(()=>setGenres([...new Set(titles.map(t=>t.genre))].sort()))},[kind,titles]);
  useEffect(()=>{
    let active=true;setLoading(true);setError("");
    if(kind==="watchlist"){
      api<{titles:Title[]}>("/api/watchlist").then(data=>{if(active){setRows(data.titles);setTotal(data.titles.length);setPages(1)}})
        .catch(loadError=>{if(active){setRows([]);setTotal(0);setError(loadError instanceof Error?loadError.message:"Unable to load My List")}})
        .finally(()=>{if(active)setLoading(false)});
      return()=>{active=false};
    }
    // Anime is a genre collection, not a database content kind: include both
    // playable anime films and anime series rather than filtering out the films.
    const apiKind=kind==="anime"||kind==="manga"?"":kind;
    const apiGenre=kind==="anime"?"Anime":kind==="manga"?"Manga":genre;
    const kindFilter=apiKind?`&kind=${apiKind}`:"";
    const timer=setTimeout(()=>{api<{titles:Title[];total:number;pages:number}>(`/api/titles?q=${encodeURIComponent(query)}&genre=${encodeURIComponent(apiGenre)}${kindFilter}&sort=${sort}&page=${page}&limit=24`)
      .then(data=>{if(active){setRows(current=>page===1?data.titles:[...current,...data.titles]);setTotal(data.total);setPages(data.pages)}})
      .catch(loadError=>{if(active){setRows([]);setTotal(0);setPages(1);setError(loadError instanceof Error?loadError.message:"Unable to load the catalog")}})
      .finally(()=>{if(active)setLoading(false)})},250);
    return()=>{active=false;clearTimeout(timer)}
  },[kind,query,genre,sort,page]);
  const toggleCatalogTitle=async(title:Title)=>{if(!await onToggle(title))return false;if(kind==="watchlist")setRows(current=>current.filter(t=>t.id!==title.id));else setRows(current=>current.map(t=>t.id===title.id?{...t,inWatchlist:!t.inWatchlist}:t));return true};
  return <main className={`catalog-page catalog-${kind}`}><div className="catalog-heading"><div><span className="eyebrow">{kind==="watchlist"?"YOUR COLLECTION":"THE LUMEN LIBRARY"}</span><h1>{kind==="movie"?"Movies":kind==="series"?"Series":kind==="anime"?"Anime":kind==="manga"?"Manga":"My List"}</h1><p>{kind==="watchlist"?"Saved for whenever you're ready":kind==="anime"?"Your personal anime collection, playing directly in Lumen":kind==="manga"?"Explore manga in your Lumen library":"Find something worth watching"}</p></div></div>
    {kind!=="watchlist"&&<div className="catalog-tools"><label className="catalog-search"><Search size={16}/><input value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}} placeholder="Search this library" aria-label="Search catalog"/></label><select value={genre} onChange={e=>{setGenre(e.target.value);setPage(1)}} aria-label="Filter by genre"><option value="">All genres</option>{genres.map(g=><option key={g}>{g}</option>)}</select><select value={sort} onChange={e=>{setSort(e.target.value);setPage(1)}} aria-label="Sort titles"><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="alphabetical">Alphabetical</option><option value="year">Release year</option></select><span>{total} results</span></div>}
    {error?<p className="provider-error" role="alert">{error}</p>:loading&&page===1 ? (
      <div className="poster-grid">{[1,2,3,4,5,6].map(i=><div className="skeleton-card" key={i}/>)}</div>
    ) : rows.length ? (
      <div className="poster-grid">{rows.map(t=><PosterCard key={t.id} title={t} onToggle={toggleCatalogTitle}/>)}</div>
    ) : (
      <><EmptyState title={kind==="watchlist"?"Your list is waiting":"No titles found"} detail={kind==="watchlist"?"Save a title and it’ll appear here":kind==="anime"?"Anime titles will appear here as the Lumen catalog grows.":kind==="manga"?"Manga titles will appear here when they are added to the library.":"Try clearing filters or searching another keyword"}/></>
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
  return <main className="detail-page"><section className="detail-hero" style={{backgroundImage:`linear-gradient(90deg,#05070b 2%,rgba(5,7,11,.84) 42%,rgba(5,7,11,.14)),linear-gradient(0deg,#05070b 0%,transparent 52%),url("${title.backdropUrl}")`}}><div className="detail-copy"><span className="eyebrow">{title.kind==="movie"?"FEATURE FILM":"LUMEN SERIES"}</span><h1>{title.name}</h1><div className="title-meta"><span>{title.year}</span><span className="rating-badge">{title.rating}</span><span>{title.duration}</span><span className="genre-pill">{title.genre}</span></div><p>{title.description}</p>{title.castCrew&&<p className="cast-crew"><strong>Cast &amp; crew</strong> {title.castCrew}</p>}<div className="hero-actions">{title.kind==="movie"&&title.hasPlayback?<button className="primary-button" onClick={()=>navigate(`/play/${title.slug}?type=movie&id=${title.id}`)}><Play size={16} fill="currentColor"/>Play</button>:title.trailerUrl?<a className="glass-button" href={title.trailerUrl} target="_blank" rel="noreferrer"><ArrowUpRight size={16}/>Trailer</a>:null}<button className="glass-button" onClick={async()=>{if(await onToggle(title))setTitle(current=>current?{...current,inWatchlist:!current.inWatchlist}:current)}}>{title.inWatchlist?<Check size={17}/>:<Plus size={17}/>}My List</button></div>{title.attribution&&<p className="media-credit">Playback source: {title.sourceProvider==="direct"?"Direct media stream":title.sourceProvider} · {title.attribution}{title.licenseUrl&&<> · <a href={title.licenseUrl} target="_blank" rel="noreferrer">{title.licenseName||"License"}</a></>}</p>}</div></section>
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
    <section className="detail-hero episode-detail-hero" style={{backgroundImage:`linear-gradient(90deg,#05070b 2%,rgba(5,7,11,.84) 44%,rgba(5,7,11,.14)),linear-gradient(0deg,#05070b 0%,transparent 52%),url("${episode.thumbnailUrl||title.backdropUrl}")`}}>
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
  const [episodes,setEpisodes]=useState<Episode[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),videoRef=useRef<HTMLVideoElement>(null),shellRef=useRef<HTMLDivElement>(null),lastProgressSave=useRef(0);
  const [playing,setPlaying]=useState(false),[currentTime,setCurrentTime]=useState(0),[duration,setDuration]=useState(0),[volume,setVolume]=useState(1),[muted,setMuted]=useState(false),[buffering,setBuffering]=useState(false),[fullscreen,setFullscreen]=useState(false),[speed,setSpeed]=useState(1);
  const watchPartyRef=useRef<{code:string}|null>(null),lastWatchPartySync=useRef(0);
  useEffect(()=>{let active=true;if(!title)return;void Promise.all([api<{party:{code:string;hostId:number}|null}>("/api/watch-parties"),api<{user:{id:number}|null}>("/api/me")]).then(async ([room,me])=>{if(!active||!room.party||room.party.hostId!==me.user?.id)return;watchPartyRef.current={code:room.party.code};await api("/api/watch-parties/"+room.party.code,{method:"PATCH",body:JSON.stringify({titleId:title.id,positionSeconds:0,isPlaying:false})}).catch(()=>{})}).catch(()=>{});return()=>{active=false}},[title?.id]);
  const syncWatchParty=(element:HTMLVideoElement,force=false)=>{const room=watchPartyRef.current,now=Date.now();if(!room||(!force&&now-lastWatchPartySync.current<1800))return;lastWatchPartySync.current=now;void api("/api/watch-parties/"+room.code,{method:"PATCH",body:JSON.stringify({positionSeconds:element.currentTime,isPlaying:!element.paused})}).catch(()=>{})};
  useEffect(()=>{let active=true;const load=async()=>{setLoading(true);setError("");setTitle(null);setEpisode(null);setPlayback(null);setPlaying(false);setCurrentTime(0);setDuration(0);try{const {title:detail}=await api<{title:Title&{seasons:Season[]}}>(`/api/titles/${slug}`);if(!active)return;setTitle(detail);const allEpisodes:Episode[]=[];for(const season of detail.seasons){const data=await api<{episodes:Episode[]}>(`/api/seasons/${season.id}/episodes`);allEpisodes.push(...data.episodes)}setEpisodes(allEpisodes);const episodeId=Number(search.get("episode"));if(episodeId){const selected=allEpisodes.find(item=>item.id===episodeId);if(!selected)throw new Error("This episode is unavailable.");const media=await api<Playback>(`/api/playback/episodes/${selected.id}`);if(active){setEpisode(selected);setPlayback(media)}}else{const media=await api<Playback>(`/api/playback/title/${slug}`);if(active)setPlayback(media)}}catch(loadError){if(active)setError(loadError instanceof Error?loadError.message:"Playback is unavailable")}finally{if(active)setLoading(false)}};void load();return()=>{active=false}},[slug,location.search]);
  const saveProgress=(position:number,total:number)=>{if(!title)return;void api("/api/progress",{method:"PUT",body:JSON.stringify({titleId:title.id,episodeId:episode?.id,positionSeconds:position,durationSeconds:total})}).catch(()=>{})};
  useEffect(()=>{const video=videoRef.current;if(!video||!playback?.playbackUrl)return;let cancelled=false,hls:import("hls.js").default|null=null;const clear=()=>{video.pause();video.removeAttribute("src");video.load()};if(playback.playbackType==="hls"){void import("hls.js").then(({default:Hls})=>{if(cancelled)return;if(Hls.isSupported()){hls=new Hls({enableWorker:true,capLevelToPlayerSize:true});hls.loadSource(playback.playbackUrl);hls.attachMedia(video);hls.on(Hls.Events.ERROR,(_event,data)=>{if(data.fatal)setError(data.type==="networkError"?"The stream could not be reached. Check the stream URL and access permissions.":"This HLS stream could not be decoded by the browser.")})}else if(video.canPlayType("application/vnd.apple.mpegurl"))video.src=playback.playbackUrl;else setError("This browser cannot play HLS streams.")}).catch(()=>setError("The HLS playback engine could not load."));return()=>{cancelled=true;hls?.destroy();clear()}}video.src=playback.playbackUrl;return clear},[playback?.playbackUrl,playback?.playbackType]);
  useEffect(()=>{const onFullscreen=()=>setFullscreen(Boolean(document.fullscreenElement));document.addEventListener("fullscreenchange",onFullscreen);return()=>document.removeEventListener("fullscreenchange",onFullscreen)},[]);
  const toggleFullscreen=async()=>{const target=shellRef.current;if(!target)return;try{if(document.fullscreenElement)await document.exitFullscreen();else if(target.requestFullscreen)await target.requestFullscreen();else if(videoRef.current&&"webkitEnterFullscreen" in videoRef.current)(videoRef.current as HTMLVideoElement&{webkitEnterFullscreen:()=>void}).webkitEnterFullscreen()}catch{/* Fullscreen unavailable. */}};
  useEffect(()=>{const onKey=(event:KeyboardEvent)=>{if(event.target instanceof HTMLElement&&(["INPUT","TEXTAREA","SELECT"].includes(event.target.tagName)||event.target.isContentEditable))return;const video=videoRef.current;if(!video)return;if(event.code==="Space"){event.preventDefault();if(video.paused)void video.play().catch(()=>{});else video.pause()}if(event.key==="ArrowLeft"){event.preventDefault();video.currentTime=Math.max(0,video.currentTime-10)}if(event.key==="ArrowRight"){event.preventDefault();video.currentTime=Math.min(video.duration||Infinity,video.currentTime+10)}if(event.key.toLowerCase()==="m"){video.muted=!video.muted;setMuted(video.muted)}if(event.key.toLowerCase()==="f")void toggleFullscreen()};window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey)});
  const togglePlay=()=>{const video=videoRef.current;if(!video)return;if(video.paused)void video.play().catch(()=>setError("Playback could not start. Tap play again or check the media source."));else video.pause()};
  const formatTime=(value:number)=>{if(!Number.isFinite(value)||value<0)return "0:00";const seconds=Math.floor(value),hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60),rest=seconds%60;return hours?`${hours}:${String(minutes).padStart(2,"0")}:${String(rest).padStart(2,"0")}`:`${minutes}:${String(rest).padStart(2,"0")}`};
  const goToEpisode=(item:Episode)=>{if(item.hasPlayback)navigate(`/play/${slug}?episode=${item.id}`)};
  const index=episode?episodes.findIndex(item=>item.id===episode.id):-1,previous=index>0?episodes[index-1]:undefined,next=index>=0?episodes[index+1]:undefined,percent=duration>0?Math.min(100,currentTime/duration*100):0;
  return <main className="player-page">
    <div className="player-topbar"><Link className="player-back" to={`/title/${encodeURIComponent(title?.slug||slug||"")}`} aria-label={`Return to ${title?.name||"title"} details`}><ArrowLeft size={17}/><span>Back to {title?.name||"title"}</span></Link><span className="player-topbar-brand"><span className="lumen-dot"/> LUMEN ORIGINAL PLAYER</span></div>
    <section className="player-stage">
      <div className="player-heading"><div><span className="eyebrow">{episode?"NOW PLAYING":"FEATURE FILM"}</span><h1>{episode?episode.title:title?.name||"Loading title"}</h1><div className="player-submeta">{title&&<><span>{title.year}</span><i/><span>{title.genre}</span><i/><span>{episode?episode.runtime:title.duration}</span></>}</div></div>{playback&&<span className="native-player-label"><span className="player-live-dot"/> LUMEN PLAYER · {playback.playbackType.toUpperCase()}</span>}</div>
      <div className={`player-shell ${playing?"is-playing":""}`} ref={shellRef}>
        {loading?<div className="player-placeholder"><span className="loading-spinner"/><h2>Preparing your film</h2><p>Connecting to the original video source…</p></div>:error?<div className="player-placeholder"><Clapperboard size={30}/><h2>Playback unavailable</h2><p>{error}</p><button className="outline-button" onClick={()=>window.location.reload()}>Try again</button></div>:playback?.playbackUrl?<>
          <video ref={videoRef} playsInline preload="metadata" className="native-player" onLoadedMetadata={async event=>{setDuration(event.currentTarget.duration||0);try{const data=await api<{titles:Record<string,unknown>[]}>("/api/progress/continue");const row=data.titles.find(item=>item.title_id===title?.id&&(episode?item.episode_id===episode.id:!item.episode_id));const position=Number(row?.position_seconds||0);if(position>5&&position<event.currentTarget.duration)event.currentTarget.currentTime=position}catch{/* Resume unavailable until progress exists. */}}} onDurationChange={event=>setDuration(event.currentTarget.duration||0)} onTimeUpdate={event=>{const video=event.currentTarget;setCurrentTime(video.currentTime);syncWatchParty(video);if(video.currentTime-lastProgressSave.current>=10){lastProgressSave.current=video.currentTime;saveProgress(video.currentTime,video.duration||0)}}} onPlay={event=>{setPlaying(true);syncWatchParty(event.currentTarget,true)}} onPause={event=>{setPlaying(false);saveProgress(event.currentTarget.currentTime,event.currentTarget.duration||0);syncWatchParty(event.currentTarget,true)}} onWaiting={()=>setBuffering(true)} onCanPlay={()=>setBuffering(false)} onPlaying={()=>setBuffering(false)} onVolumeChange={event=>{setVolume(event.currentTarget.volume);setMuted(event.currentTarget.muted)}} onEnded={event=>{saveProgress(event.currentTarget.currentTime,event.currentTarget.duration||0);if(next)goToEpisode(next)}} onError={()=>setError("The provider could not play this file. It may have been removed or use an unsupported format.")}/>
          {(!playing||buffering)&&<div className="player-center-layer">{buffering&&playing?<span className="player-buffering"><span/><span/><span/></span>:<button className="player-big-play" onClick={togglePlay} aria-label="Play video"><Play size={32} fill="currentColor"/></button>}</div>}
          <div className="player-controls" onClick={event=>event.stopPropagation()}><div className="player-progress-wrap"><input aria-label="Seek video" className="player-progress" type="range" min="0" max={duration||100} step="0.1" value={Math.min(currentTime,duration||100)} style={{"--played":`${percent}%`} as React.CSSProperties} onChange={event=>{const value=Number(event.target.value);if(videoRef.current){videoRef.current.currentTime=value;setCurrentTime(value)}}}/></div>
            <div className="player-control-row"><div className="player-control-group"><button className="player-control-button" onClick={togglePlay} aria-label={playing?"Pause":"Play"}>{playing?<span className="player-pause-icon"><i/><i/></span>:<Play size={20} fill="currentColor"/>}</button><button className="player-control-button" onClick={()=>{if(videoRef.current)videoRef.current.currentTime=Math.max(0,videoRef.current.currentTime-10)}} aria-label="Back 10 seconds"><span className="player-skip-icon">−10</span></button><button className="player-control-button" onClick={()=>{if(videoRef.current)videoRef.current.currentTime=Math.min(duration,videoRef.current.currentTime+10)}} aria-label="Forward 10 seconds"><span className="player-skip-icon">+10</span></button><span className="player-time">{formatTime(currentTime)} <em>/</em> {formatTime(duration)}</span></div>
              <div className="player-control-group"><div className="player-volume"><button className="player-control-button" onClick={()=>{if(videoRef.current){videoRef.current.muted=!videoRef.current.muted;setMuted(videoRef.current.muted)}}} aria-label={muted||volume===0?"Unmute":"Mute"}>{muted||volume===0?<span className="player-volume-word">OFF</span>:<span className="player-volume-word">VOL</span>}</button><input aria-label="Volume" type="range" min="0" max="1" step="0.05" value={muted?0:volume} onChange={event=>{const value=Number(event.target.value);if(videoRef.current){videoRef.current.volume=value;videoRef.current.muted=value===0;setVolume(value);setMuted(value===0)}}}/></div><select className="player-speed" aria-label="Playback speed" value={speed} onChange={event=>{const value=Number(event.target.value);setSpeed(value);if(videoRef.current)videoRef.current.playbackRate=value}}><option value="0.75">0.75×</option><option value="1">Normal</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option></select><button className="player-control-button" onClick={()=>void toggleFullscreen()} aria-label={fullscreen?"Exit fullscreen":"Enter fullscreen"}>{fullscreen?<span className="player-full-word">EXIT</span>:<span className="player-full-word">FULL</span>}</button></div>
            </div>
          </div>
        </>:<div className="player-placeholder"><Clapperboard size={30}/><h2>No verified playback source</h2><p>This title is not available for playback.</p></div>}
      </div>
      <div className="player-underbar"><span><span className="player-quality-dot"/> STREAMING INSIDE LUMEN</span><span>Keyboard: Space play/pause · ←/→ seek 10s · M mute · F fullscreen</span></div>
    </section>
    <section className="player-information"><div className="player-info-main"><span className="eyebrow">NOW SHOWING ON LUMEN</span><h2>{episode?episode.title:title?.name||""}</h2><p>{episode?.description||title?.description||""}</p><div className="player-info-tags">{title&&<><span>{title.year}</span><span>{title.rating}</span><span>{title.genre}</span><span>{episode?episode.runtime:title.duration}</span></>}</div>{playback?.attribution&&<p className="player-attribution">Source: {playback.attribution}{playback.licenseUrl&&<> · <a href={playback.licenseUrl} target="_blank" rel="noreferrer">{playback.licenseName||"License"}</a></>}</p>}</div>
      <div className="player-info-side"><div className="player-side-card"><span className="eyebrow">PLAYBACK EXPERIENCE</span><strong>Native Lumen playback</strong><p>Your film plays right here in Lumen. No external video site or embedded third-party player.</p></div>{episode&&<div className="player-episode-controls"><button className="outline-button" onClick={()=>previous&&goToEpisode(previous)} disabled={!previous}>Previous episode</button><button className="outline-button" onClick={()=>next&&goToEpisode(next)} disabled={!next}>Next episode <ArrowRight size={14}/></button></div>}</div>
    </section>
  </main>
}

function SwitchAccountsModal({activeUser,onClose,onSwitch,onAddAccount,onToast}:{activeUser:User|null;onClose:()=>void;onSwitch:(u:User)=>void;onAddAccount:()=>void;onToast:(v:string)=>void}){
  const [accounts,setAccounts]=useState<User[]>([]),[busy,setBusy]=useState(false);
  useEffect(()=>{api<{accounts:User[]}>("/api/auth/accounts").then(d=>setAccounts(d.accounts)).catch(e=>onToast(e instanceof Error?e.message:"Unable to load accounts"))},[]);
  const choose=async(id:number)=>{setBusy(true);try{const d=await api<{user:User}>("/api/auth/switch",{method:"POST",body:JSON.stringify({userId:id})});onSwitch(d.user)}catch(e){onToast(e instanceof Error?e.message:"Unable to switch accounts")}finally{setBusy(false)}};
  return <div className="modal-backdrop auth-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><div className="auth-modal account-switch-modal" role="dialog" aria-modal="true" aria-labelledby="switch-accounts-title"><button className="modal-close" onClick={onClose} aria-label="Close"><X size={19}/></button><span className="eyebrow">YOUR LUMEN ACCOUNTS</span><h2 id="switch-accounts-title">Switch accounts</h2><p className="account-switch-intro">Choose an account already signed in on this device.</p><div className="account-switch-list">{accounts.map(account=><button key={account.id} type="button" disabled={busy||account.id===activeUser?.id} className={"account-switch-item "+(account.id===activeUser?.id?"current":"")} onClick={()=>void choose(account.id)}><span className="account-switch-avatar">{account.avatar==="spark"?"L":account.displayName.charAt(0).toUpperCase()}</span><span className="account-switch-details"><strong>{account.displayName}</strong><small>{account.email}</small></span><span className="account-switch-status">{account.id===activeUser?.id?"Current": "Switch"}</span></button>)}</div><button className="primary-button account-add-button" type="button" onClick={onAddAccount}><Plus size={16}/> Add another account</button></div></div>;
}
function AuthModal({mode,setMode,close,setUser,onToast}:{mode:"login"|"register";setMode:(v:"login"|"register")=>void;close:()=>void;setUser:(u:User)=>void;onToast:(v:string)=>void}){
  const [name,setName]=useState(""),[username,setUsername]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[busy,setBusy]=useState(false);
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);try{const d=await api<{user:User}>(`/api/auth/${mode}`,{method:"POST",body:JSON.stringify({name,username,email,password})});setUser(d.user);close();onToast(mode==="login"?`Welcome back, ${d.user.displayName}`:"Your profile is ready")}catch(error){onToast(error instanceof Error?error.message:"Unable to continue")}finally{setBusy(false)}};
  return <div className="modal-backdrop auth-backdrop" onMouseDown={e=>e.target===e.currentTarget&&close()}>
    <div className="auth-modal" role="dialog" aria-modal="true">
      <button className="modal-close" onClick={close} aria-label="Close"><X size={19}/></button>
      <div className="auth-logo" aria-label="Lumen"><LumenStarMark className="brand-mark-image auth-star-mark"/><span>lumen</span></div>
      <span className="eyebrow">{mode==="login"?"WELCOME BACK":"MAKE YOURSELF AT HOME"}</span>
      <h2>{mode==="login"?"Lumen missed you":"A better kind of watchlist"}</h2>
      <form onSubmit={submit}>
        {mode==="register"&&<><label>Your name<input value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={50}/></label><label>Username<input value={username} onChange={e=>setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g,"").slice(0,20))} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" autoCapitalize="none" autoCorrect="off" placeholder="Choose a unique username"/></label><p className="form-hint">3–20 characters. Letters, numbers, and underscores only.</p></>}
        <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
        <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} maxLength={72}/></label>
        <button className="primary-button auth-submit" disabled={busy}>{busy?"One moment":mode==="login"?"Sign in":"Create account"}<ArrowRight size={16}/></button>
      </form>
      <div className="auth-switch">{mode==="login"?"New to Lumen?":"Already have an account?"}<button onClick={()=>setMode(mode==="login"?"register":"login")}>{mode==="login"?"Create an account":"Sign in"}</button></div>
    </div>
  </div>
}
function AuthPage({mode,setUser,onToast}:{mode:"login"|"register";setUser:(u:User)=>void;onToast:(v:string)=>void}){
  const [name,setName]=useState(""),[username,setUsername]=useState(""),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[busy,setBusy]=useState(false),[reset,setReset]=useState(false),navigate=useNavigate();
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);try{const d=await api<{user:User}>(`/api/auth/${mode}`,{method:"POST",body:JSON.stringify({name,username,email,password})});setUser(d.user);navigate("/") }catch(error){onToast(error instanceof Error?error.message:"Unable to continue")}finally{setBusy(false)}};
  if(reset)return <main className="auth-page"><ResetPassword onDone={()=>setReset(false)} onToast={onToast}/></main>
  return <main className="auth-page">
    <div className="auth-modal auth-page-card">
      <div className="auth-logo auth-page-logo" aria-label="Lumen"><LumenStarMark className="brand-mark-image auth-star-mark"/><span>lumen</span></div>
      <span className="eyebrow">{mode==="login"?"WELCOME BACK":"MAKE YOURSELF AT HOME"}</span>
      <h2>{mode==="login"?"Lumen missed you":"Create your profile"}</h2>
      <form onSubmit={submit}>
        {mode==="register"&&<><label>Your name<input value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={50}/></label><label>Username<input value={username} onChange={e=>setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g,"").slice(0,20))} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" autoCapitalize="none" autoCorrect="off" placeholder="Choose a unique username"/></label><p className="form-hint">3–20 characters. Letters, numbers, and underscores only.</p></>}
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

function ProfileView({currentUser,onToast}:{currentUser:User;onToast:(v:string)=>void}){
  const {id}=useParams();
  const [profile,setProfile]=useState<PublicProfile|null>(null);
  const [level,setLevel]=useState({level:1,xp:0,nextLevelXp:1000});
  const [badges,setBadges]=useState<ProfileBadge[]>([]);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{let active=true;setLoading(true);api<{profile:PublicProfile;level:number;xp:number;nextLevelXp:number;badges:ProfileBadge[]}>("/api/profiles/"+id).then(d=>{if(active){setProfile(d.profile);setLevel({level:d.level,xp:d.xp,nextLevelXp:d.nextLevelXp});setBadges(d.badges||[])}}).catch(e=>{if(active)onToast(e instanceof Error?e.message:"Unable to load profile")}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[id]);
  if(loading)return <main className="public-profile-page"><div className="public-profile-loading">Loading profile…</div></main>;
  if(!profile)return <main className="public-profile-page"><div className="public-profile-loading">Profile not found.</div></main>;
  const shareProfile=async()=>{
    const url=window.location.href;
    try{
      if(navigator.share){await navigator.share({title:profile.displayName+" | Lumen",text:"View "+profile.displayName+"'s Lumen profile",url});return}
      await navigator.clipboard.writeText(url);onToast("Profile link copied to clipboard.");
    }catch(error){
      if(error instanceof Error&&error.name==="AbortError")return;
      try{await navigator.clipboard.writeText(url);onToast("Profile link copied to clipboard.")}catch{onToast("Unable to share this profile from this browser.")}
    }
  };  const ownProfile=profile.id===currentUser.id;
  const progress=Math.max(0,Math.min(100,level.xp/Math.max(1,level.nextLevelXp)*100));
  const joined=profile.joinedAt?new Date(profile.joinedAt).toLocaleDateString(undefined,{month:"long",year:"numeric"}):"";
  const avatarLetter=profile.avatar==="spark"?"L":profile.avatar==="moon"?"M":profile.avatar==="wave"?"W":profile.avatar==="sun"?"S":profile.displayName.charAt(0).toUpperCase();
  return <main className="public-profile-page">
    <div className="public-profile-topline"><Link to="/" className="public-profile-back"><ArrowLeft size={15}/>Back to Lumen</Link><span>YOUR SPACE ON LUMEN</span></div>
    <section className="public-profile-card">
      <div className="public-profile-banner">
        <div className="public-profile-banner-glow"/>
        <div className="public-profile-banner-copy"><span>THE LUMEN COMMUNITY</span><strong>Every story leaves a mark.</strong></div>
        <div className="public-profile-banner-wordmark" aria-hidden="true">LUMEN</div>
      </div>
      <div className="public-profile-identity">
        <div className={"public-profile-avatar public-avatar-"+profile.avatar}><span>{avatarLetter}</span><i/></div>
        <div className="public-profile-identity-copy">
          <span className="public-profile-member-tag">LUMEN MEMBER</span>
          <h1>{profile.displayName}</h1>
          <div className="public-profile-status"><i/>{profile.status||"Available"}</div>
        </div>
        {ownProfile&&<div className="public-profile-actions"><button className="public-profile-share" type="button" onClick={shareProfile} aria-label="Share profile" title="Share profile"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 10.7 6.6-4.4M8.7 13.3l6.6 4.4"/></svg></button><Link className="public-profile-edit" to="/account/profile"><UserRound size={15}/>Edit profile</Link></div>}
      </div>
      <div className="public-profile-meta">{joined&&<span>Member since {joined}</span>}<span>Level {level.level}</span></div>
    </section>
    <div className="public-profile-content public-profile-content-badges">
      <section className="public-profile-section public-profile-about">
        <div className="public-profile-section-head"><div><span>PROFILE</span><h2>About</h2></div></div>
        <p>{profile.bio?.trim()||"This member hasn't added a bio yet."}</p>
      </section>
      <section className="public-profile-section public-profile-badges">
        <div className="public-profile-section-head"><div><span>COLLECTED ALONG THE WAY</span><h2>Badges</h2></div><span className="public-profile-badge-count">{badges.filter(b=>b.earned).length} EARNED</span></div>
        {badges.some(b=>b.earned)?<div className="public-profile-badge-grid">{badges.filter(b=>b.earned).map(b=><div className="public-profile-badge" key={b.id}><div className="public-profile-badge-icon">{b.id==="lumen-admin"?<Shield size={19}/>:<Crown size={19}/>}</div><div className="public-profile-badge-copy"><strong>{b.name}</strong><span>{b.description}</span></div></div>)}</div>:<p className="public-profile-badges-empty">No badges earned yet. Every journey starts somewhere.</p>}
        {badges.some(b=>!b.earned)&&<div className="public-profile-next-badges"><span className="public-profile-next-label">NEXT MILESTONES</span>{badges.filter(b=>!b.earned).slice(0,4).map(b=><div className="public-profile-next-badge" key={b.id}><div><strong>{b.name}</strong><span>{b.description}</span></div><span>{b.progress}/{b.target}</span></div>)}</div>}
      </section>      <section className="public-profile-section public-profile-progress">
        <div className="public-profile-section-head"><div><span>YOUR JOURNEY</span><h2>Level progress</h2></div><span className="public-profile-level-pill">LEVEL {level.level}</span></div>
        <div className="public-profile-level-summary"><strong>{level.xp.toLocaleString()} <small>XP</small></strong><span>{level.nextLevelXp.toLocaleString()} XP to next level</span></div>
        <div className="public-profile-level-track"><span style={{width:progress+"%"}}/></div>
        <div className="public-profile-level-foot"><span>{Math.round(progress)}% complete</span><span>{Math.max(0,level.nextLevelXp-level.xp).toLocaleString()} XP remaining</span></div>
        <p className="public-profile-level-note">Watch, read, listen, and connect to earn experience across Lumen.</p>
      </section>
    </div>
  </main>
}function Account({user,setUser,onToast,onSignOut}:{user:User;setUser:(u:User)=>void;onToast:(v:string)=>void;onSignOut:()=>void}){
  const location=useLocation();
  const accountPath=location.pathname.replace(/\/+$/, "")||"/account";
  const sections=["overview","profile","security","connections","billing","membership"] as const;
  const section=accountPath.startsWith("/account/")?accountPath.slice("/account/".length):"";
  if(!sections.includes(section as typeof sections[number]))return <Navigate to="/account/overview" replace/>;
  return <main className="account-page">
    <header className="account-hero-card">
      <div className="account-hero-identity">
        <span className="avatar account-hero-avatar">{user.avatar==="spark"?"L":user.displayName.charAt(0).toUpperCase()}</span>
        <div className="account-hero-copy">
          <span className="eyebrow">YOUR LUMEN ACCOUNT</span>
          <h1>{user.displayName}</h1>
          <p>{user.email} <span className="account-hero-sep">·</span> <span className="account-hero-tier">Lumen Free</span></p>
        </div>
      </div>
      <div className="account-hero-actions">
        <Link className="account-profile-link" to={"/profile/"+user.id}><UserRound size={15}/>Public profile</Link>
        <button className="account-signout" onClick={onSignOut}><LogOut size={15}/>Sign out</button>
      </div>
    </header>
    <nav className="account-dock" aria-label="Account settings navigation">
      <NavLink end to="/account/overview" className={({isActive})=>isActive?"account-tab active":"account-tab"}><Settings size={15}/>Overview</NavLink>
      <NavLink end to="/account/profile" className={({isActive})=>isActive?"account-tab active":"account-tab"}><UserRound size={15}/>Profile</NavLink>
      <NavLink end to="/account/security" className={({isActive})=>isActive?"account-tab active":"account-tab"}><Shield size={15}/>Security</NavLink>
      <NavLink end to="/account/connections" className={({isActive})=>isActive?"account-tab active":"account-tab"}><ArrowUpRight size={15}/>Linked accounts</NavLink>
      <NavLink end to="/account/billing" className={({isActive})=>isActive?"account-tab active":"account-tab"}><CreditCard size={15}/>Billing</NavLink>
      <NavLink end to="/account/membership" className={({isActive})=>isActive?"account-tab active":"account-tab"}><Crown size={15}/>Membership</NavLink>
    </nav>
    <section className="account-content">
      {section==="overview"&&<AccountOverview user={user}/>}
      {section==="profile"&&<AccountProfile user={user} setUser={setUser} onToast={onToast}/>}
      {section==="security"&&<AccountSecurity onToast={onToast} onSignOut={onSignOut}/>}
      {section==="connections"&&<AccountConnections/>}
      {section==="billing"&&<AccountBilling/>}
      {section==="membership"&&<AccountMembership/>}
    </section>
  </main>
}

function AccountOverview({user}:{user:User}){
  return <div className="account-panel-stack">
    <div className="account-bento-top">
      <section className="settings-card account-identity-card">
        <div className="account-card-head">
          <span className="eyebrow">ACCOUNT STATUS</span>
          <span className="plan-status">ACTIVE</span>
        </div>
        <div className="identity-row">
          <span className="avatar identity-avatar">{user.avatar==="spark"?"L":user.displayName.charAt(0).toUpperCase()}</span>
          <div><strong>{user.displayName}</strong><small>{user.email}</small></div>
        </div>
        <div className="account-card-foot">
          <Link to="/account/profile" className="account-inline-link">Edit profile <ChevronRight size={14}/></Link>
        </div>
      </section>
      <section className="membership-banner">
        <div className="account-card-head">
          <span className="eyebrow">MEMBERSHIP</span>
          <span className="plan-status">CURRENT PLAN</span>
        </div>
        <div className="membership-summary-row">
          <div className="membership-emblem"><Crown size={20}/></div>
          <div className="membership-copy">
            <h2>Lumen Free</h2>
            <p>Full access to your library, watchlists, and social rooms at no cost.</p>
          </div>
        </div>
        <div className="account-card-foot">
          <Link to="/account/membership" className="account-inline-link">View plan details <ChevronRight size={14}/></Link>
        </div>
      </section>
    </div>
    <section className="settings-card account-shortcut-panel">
      <div className="account-panel-subhead">
        <h2>Quick access</h2>
        <p>Jump straight to the section you want to update.</p>
      </div>
      <div className="account-overview-list">
        <Link to="/account/profile" className="account-shortcut"><span className="settings-icon"><UserRound size={17}/></span><span><strong>Personal details</strong><small>Display name, bio, status, and sign-in email</small></span><ChevronRight size={16}/></Link>
        <Link to="/account/security" className="account-shortcut"><span className="settings-icon"><Shield size={17}/></span><span><strong>Sign-in &amp; security</strong><small>Password protection and account lifecycle</small></span><ChevronRight size={16}/></Link>
        <Link to="/account/connections" className="account-shortcut"><span className="settings-icon"><ArrowUpRight size={17}/></span><span><strong>Linked accounts</strong><small>External platform integrations</small></span><ChevronRight size={16}/></Link>
        <Link to="/account/billing" className="account-shortcut"><span className="settings-icon"><CreditCard size={17}/></span><span><strong>Billing &amp; history</strong><small>Payment methods and invoices</small></span><ChevronRight size={16}/></Link>
      </div>
    </section>
  </div>
}
function AccountProfile({user,setUser,onToast}:{user:User;setUser:(u:User)=>void;onToast:(v:string)=>void}){
  const [displayName,setDisplayName]=useState(user.displayName),[username,setUsername]=useState(user.username||""),[avatar,setAvatar]=useState(user.avatar),[email,setEmail]=useState(user.email);
  const [bio,setBio]=useState(""),[status,setStatus]=useState("Available"); useEffect(()=>{api<{profile:PublicProfile}>("/api/profiles/"+user.id).then(d=>{setBio(d.profile.bio||"");setStatus(d.profile.status||"Available")}).catch(()=>{})},[user.id]);
  const saveProfile=async(e:React.FormEvent)=>{e.preventDefault();try{const d=await api<{user:User}>("/api/account/profile",{method:"PATCH",body:JSON.stringify({displayName,username,avatar,bio,status})});setUser(d.user);onToast("Profile updated")}catch(error){onToast(error instanceof Error?error.message:"Unable to update profile")}};
  const saveEmail=async(e:React.FormEvent)=>{e.preventDefault();try{const d=await api<{user:User}>("/api/account/email",{method:"PATCH",body:JSON.stringify({email})});setUser(d.user);onToast("Email updated")}catch(error){onToast(error instanceof Error?error.message:"Unable to update email")}};
  return <div className="account-two-col">
    <section className="settings-card">
      <div className="settings-card-heading"><span className="settings-icon"><UserRound size={17}/></span><div><h2>Display profile</h2><p>How your name, bio, and badge appear across Lumen.</p></div></div>
      <form onSubmit={saveProfile}>
        <div className="account-field-row">
          <label>Display name<input value={displayName} onChange={e=>setDisplayName(e.target.value)} required minLength={2}/></label>
          <label>Username<input value={username} onChange={e=>setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g,"").slice(0,20))} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" autoCapitalize="none" autoCorrect="off"/></label>
          <label>Profile status<input value={status} onChange={e=>setStatus(e.target.value)} maxLength={40} placeholder="Available"/></label>
        </div>
        <label>Bio<textarea value={bio} onChange={e=>setBio(e.target.value)} maxLength={240} rows={3} placeholder="A little about you"/></label>
        <fieldset><legend>Choose an avatar</legend><div className="avatar-options">{["spark","moon","wave","sun"].map(a=><button type="button" key={a} className={avatar===a?"avatar-choice selected":"avatar-choice"} onClick={()=>setAvatar(a)} aria-label={"Use "+a+" avatar"}><span>{a==="spark"?"L":a==="moon"?"M":a==="wave"?"W":"S"}</span></button>)}</div></fieldset>
        <button className="primary-button">Save profile</button>
      </form>
    </section>
    <div className="account-side-stack">
      <section className="settings-card">
        <div className="settings-card-heading"><span className="settings-icon"><Settings size={17}/></span><div><h2>Email address</h2><p>Used for signing in and account recovery.</p></div></div>
        <form onSubmit={saveEmail}>
          <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
          <button className="secondary-button">Update email</button>
        </form>
      </section>
      <section className="settings-card account-public-preview">
        <div className="settings-card-heading"><span className="settings-icon"><ArrowUpRight size={17}/></span><div><h2>Public profile</h2><p>See how members view your page.</p></div></div>
        <Link className="secondary-button account-preview-btn" to={"/profile/"+user.id}>Open public profile</Link>
      </section>
    </div>
  </div>
}
function AccountSecurity({onToast,onSignOut}:{onToast:(v:string)=>void;onSignOut:()=>void}){
  const [currentPassword,setCurrentPassword]=useState(""),[newPassword,setNewPassword]=useState("");
  const savePassword=async(e:React.FormEvent)=>{e.preventDefault();try{await api("/api/account/password",{method:"PATCH",body:JSON.stringify({currentPassword,newPassword})});setCurrentPassword("");setNewPassword("");onToast("Password updated")}catch(error){onToast(error instanceof Error?error.message:"Unable to update password")}};
  const deleteAccount=async()=>{if(!confirm("Delete your Lumen account and all private data? This cannot be undone."))return;try{await api("/api/account",{method:"DELETE"});onSignOut()}catch(error){onToast(error instanceof Error?error.message:"Unable to delete account")}};
  return <div className="account-panel-stack">
    <section className="settings-card">
      <div className="settings-card-heading"><span className="settings-icon"><Shield size={17}/></span><div><h2>Change password</h2><p>Choose a strong password you do not use elsewhere.</p></div></div>
      <form onSubmit={savePassword}>
        <div className="account-field-row">
          <label>Current password<input type="password" value={currentPassword} onChange={e=>setCurrentPassword(e.target.value)} required autoComplete="current-password"/></label>
          <label>New password<input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} required minLength={8} autoComplete="new-password"/></label>
        </div>
        <p className="form-hint">Use at least 8 characters, including a letter and a number.</p>
        <button className="secondary-button">Update password</button>
      </form>
    </section>
    <section className="settings-card danger-card"><div><h2>Delete account</h2><p>Permanently remove your account, watchlist, and playback history.</p></div><button className="danger-button" onClick={deleteAccount}><Trash2 size={15}/>Delete account</button></section>
  </div>
}

function AccountConnections(){
  return <div className="account-panel-stack">
    <section className="settings-card" aria-label="Linked accounts coming soon">
      <div className="settings-card-heading">
        <span className="settings-icon"><ArrowUpRight size={17}/></span>
        <div><h2>Linked accounts</h2><p>External service connections are on the way.</p></div>
        <span className="plan-status">COMING SOON</span>
      </div>
      <p className="form-hint account-solo-note">This section will let you manage supported external accounts when integrations launch. Your Lumen account continues working normally in the meantime.</p>
    </section>
  </div>
}

function AccountBilling(){
  return <div className="account-panel-stack">
    <section className="settings-card billing-card"><div className="billing-summary"><span className="settings-icon"><CreditCard size={18}/></span><div><h2>Payment methods</h2><p>No payment method is attached to this account.</p></div><span className="plan-status free-status">NOT SET UP</span></div><div className="billing-details"><div><span>Current plan</span><strong>Lumen Free</strong></div><div><span>Next payment</span><strong>None scheduled</strong></div><div><span>Payment method</span><strong>Not added</strong></div></div><p className="billing-note">Lumen does not currently collect subscription payments. Payment methods, invoices, and billing history will become available if paid memberships launch.</p></section>
    <section className="settings-card"><div className="settings-card-heading"><span className="settings-icon"><Info size={17}/></span><div><h2>Billing history</h2><p>No invoices or subscription payments exist for this account.</p></div></div><div className="billing-empty">There is nothing to display yet.</div></section>
  </div>
}
function AccountMembership(){
  return <div className="account-panel-stack">
    <section className="membership-banner"><div className="account-card-head"><span className="eyebrow">CURRENT MEMBERSHIP</span><span className="plan-status">ACTIVE</span></div><div className="membership-summary-row"><div className="membership-emblem"><Crown size={22}/></div><div className="membership-copy"><h2>Lumen Free</h2><p>Your account is active. There is no subscription charge.</p></div></div></section>
    <section className="premium-card"><div className="premium-content"><span className="premium-kicker"><Crown size={14}/>THE NEXT LEVEL OF LUMEN</span><h2>Make room for more.</h2><p>We are shaping Lumen Premium with an elevated viewing experience and more ways to enjoy your library. Premium is not available to purchase yet.</p><div className="premium-benefits"><span><Check size={14}/>An enhanced viewing experience</span><span><Check size={14}/>More ways to personalize your library</span><span><Check size={14}/>A membership built around movie lovers</span></div></div><div className="premium-action"><span>COMING SOON</span><button type="button" disabled aria-disabled="true">Premium coming soon</button><small>No charge. No commitment.</small></div></section>
  </div>
}
function StudioReadingSubmissions({onToast}:{onToast:(message:string)=>void}){
 const [items,setItems]=useState<any[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState<number|null>(null),[error,setError]=useState("");
 const load=async()=>{try{const data=await api<{items:any[]}>("/api/admin/library-submissions");setItems(data.items||[]);setError("")}catch(e){setError(e instanceof Error?e.message:"Unable to load applications.")}finally{setLoading(false)}};
 useEffect(()=>{void load()},[]);
 const review=async(id:number,decision:"approve"|"deny")=>{setBusy(id);try{await api("/api/admin/library-submissions/"+id,{method:"PATCH",body:JSON.stringify({decision})});await load();onToast(decision==="approve"?"Edition approved and published to the public library.":"Application denied; the member's copy remains private.")}catch(e){onToast(e instanceof Error?e.message:"Unable to review application.")}finally{setBusy(null)}};
 return <section className="library-panel studio-submissions"><div className="library-toolbar"><strong>Community reading applications</strong><span>{items.filter(item=>item.status==="pending").length} awaiting review</span></div>{error&&<p className="studio-upload-error">{error}</p>}{loading?<p className="table-empty">Loading applications…</p>:items.length?<div className="studio-submission-list">{items.map(item=><article key={item.id}><div className="studio-submission-main">{item.coverPath&&<img className="studio-submission-cover" src={"/api/admin/library-submissions/"+item.id+"/cover"} alt={item.title+" cover"}/>}<span className="eyebrow">{String(item.mediaType||"book").toUpperCase()} · {String(item.status).toUpperCase()}</span><h3>{item.title}</h3><p>{item.author} · {item.genre||"Uncategorized"}</p><a className="studio-review-file" href={"/api/admin/library-submissions/"+item.id+"/file"} target="_blank" rel="noreferrer">Open submitted PDF <ArrowUpRight size={13}/></a><p className="studio-submission-owner">Submitted by {item.displayName||item.userName} · {item.email}</p>{item.description&&<p>{item.description}</p>}{item.note&&<blockquote>{item.note}</blockquote>}</div><div className="studio-submission-actions">{item.status==="pending"?<><button type="button" className="outline-button" disabled={busy===item.id} onClick={()=>void review(item.id,"deny")}>Deny</button><button type="button" className="primary-button" disabled={busy===item.id} onClick={()=>void review(item.id,"approve")}>{busy===item.id?"Reviewing…":"Approve & publish"}</button></>:<span className={item.status==="approved"?"published":"draft-status"}>{item.status==="approved"?"Published":"Denied"}</span>}</div></article>)}</div>:<p className="table-empty">No reading applications have been submitted yet.</p>}</section>;
}
function Studio({onToast,onUpdated}:{onToast:(v:string)=>void;onUpdated:()=>Promise<void>}){
  const [titles,setTitles]=useState<Title[]>([]),[counts,setCounts]=useState<Record<string,number>>({}),[members,setMembers]=useState<Record<string,unknown>[]>([]),[tab,setTab]=useState<"library"|"members"|"series"|"playback"|"submissions">("library"),[filter,setFilter]=useState(""),[formOpen,setFormOpen]=useState(false),[editing,setEditing]=useState<Title|null>(null);
  const empty:Title={id:0,slug:"",name:"",kind:"series",year:new Date().getFullYear(),genre:"Anime",rating:"TV-14",duration:"",description:"",posterUrl:"",backdropUrl:"",trailerUrl:"",videoUrl:"",featured:false,status:"draft"};
  const [form,setForm]=useState<Title>(empty),[formBusy,setFormBusy]=useState(false),[formError,setFormError]=useState("");
  const load=async()=>{try{const [td,sm,mb]=await Promise.all([api<{titles:Title[]}>("/api/admin/titles"),api<{counts:Record<string,number>}>("/api/admin/summary"),api<{members:Record<string,unknown>[]}>(`/api/admin/members?q=${encodeURIComponent(filter)}`)]);setTitles(td.titles);setCounts(sm.counts);setMembers(mb.members)}catch(error){onToast(error instanceof Error?error.message:"Could not load Studio")}};
  useEffect(()=>{void load()},[]);
  useEffect(()=>{const timer=setTimeout(()=>{if(tab==="members")void load()},300);return()=>clearTimeout(timer)},[filter]);
  const open=(title?:Title)=>{setEditing(title??null);setForm(title?{...title}:empty);setFormError("");setFormOpen(true)};
  const submit=async(e:React.FormEvent)=>{e.preventDefault();if(formBusy)return;setFormBusy(true);setFormError("");try{const saved=await api<{title:Title}>(`/api/admin/titles${editing?`/${editing.id}`:""}`,{method:editing?"PUT":"POST",body:JSON.stringify({...form,status:editing?form.status:"draft"})});const fresh=await api<{titles:Title[]}>("/api/admin/titles");if(!fresh.titles.some(item=>item.id===saved.title.id))throw new Error("The server accepted this title but it did not reappear when Studio reloaded the persistent library. The form is still open; do not submit again.");setTitles(fresh.titles);setFormOpen(false);await Promise.all([load(),onUpdated()]);onToast(editing?"Title updated":"Title saved as a persistent draft")}catch(error){setFormError(error instanceof Error?error.message:"Unable to save title")}finally{setFormBusy(false)}};
  const remove=async(title:Title)=>{if(!confirm(`Delete "${title.name}"?`))return;try{await api(`/api/admin/titles/${title.id}`,{method:"DELETE"});await Promise.all([load(),onUpdated()]);onToast("Title deleted")}catch(error){onToast(error instanceof Error?error.message:"Unable to delete title")}};
  const filtered=titles.filter(t=>`${t.name} ${t.genre} ${t.kind}`.toLowerCase().includes(filter.toLowerCase()));
  return <main className="studio"><div className="studio-heading"><div><span className="eyebrow"><Shield size={13}/>LUMEN STUDIO</span><h1>Welcome to Lumen Studio.</h1><p>Manage the complete Lumen library.</p></div></div>
    {tab==="library"&&<div className="stat-grid">{[
      ["Total titles",counts.titles],["Movies",counts.movies],["Series",counts.series],["Seasons",counts.seasons],["Episodes",counts.episodes],["Members",counts.members],["Published",counts.published],["Drafts",counts.drafts]
    ].map(([label,value])=><div className="stat-card" key={String(label)}><span>{label}</span><strong>{Number(value||0).toLocaleString()}</strong></div>)}</div>}
    <div className="studio-workspace">
      <aside className="studio-sidebar" aria-label="Studio sections">
        <div className="studio-nav-group"><span>OVERVIEW</span><button className={tab==="library"?"active":""} onClick={()=>setTab("library")}><Film size={16}/>Content library</button></div>
        <div className="studio-nav-group"><span>CONTENT TOOLS</span><button className={tab==="series"?"active":""} onClick={()=>setTab("series")}><Clapperboard size={16}/>Series structure</button><button className={tab==="playback"?"active":""} onClick={()=>setTab("playback")}><Play size={16}/>Playback sources</button></div>
        <div className="studio-nav-group"><span>REVIEW</span><button className={tab==="submissions"?"active":""} onClick={()=>setTab("submissions")}><BookOpen size={16}/>Community submissions</button></div>
        <div className="studio-nav-group"><span>PEOPLE</span><button className={tab==="members"?"active":""} onClick={()=>setTab("members")}><UserRound size={16}/>Members</button></div>
      </aside>
      <div className="studio-content">
        <div className="studio-section-heading"><div><span className="eyebrow">STUDIO WORKSPACE</span><h2>{tab==="library"?"Content library":tab==="series"?"Series structure":tab==="playback"?"Playback sources":tab==="submissions"?"Community submissions":"Members"}</h2><p>{tab==="library"?"Manage titles, metadata, publishing status, and verified sources.":tab==="series"?"Organize seasons and episodes for your series.":tab==="playback"?"Connect and manage playback sources for your catalog.":tab==="submissions"?"Review member applications to publish reading editions on Lumen.":"Review and manage Lumen member accounts."}</p></div>{tab==="library"&&<button className="primary-button" onClick={()=>open()}><Plus size={16}/>Add title</button>}</div>
    {tab==="submissions"&&<StudioReadingSubmissions onToast={onToast}/>}{tab==="playback"&&<DirectPlaybackImport series={titles.filter(t=>t.kind==="series")} onToast={onToast} onImported={async()=>{await Promise.all([load(),onUpdated()])}}/>}
    {tab==="library"&&<section className="library-panel"><div className="library-toolbar"><label className="table-search"><Search size={16}/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Find a title"/></label><span>{filtered.length} titles</span></div><div className="table-wrap"><table><thead><tr><th>Title</th><th>Type</th><th>Year</th><th>Genre</th><th>Source / Rights</th><th>Status</th><th/></tr></thead><tbody>{filtered.map(t=><tr key={t.id}><td><div className="table-title"><img src={t.posterUrl} alt=""/><span><strong>{t.name}</strong><small>{t.duration}</small></span></div></td><td>{t.kind}</td><td>{t.year}</td><td>{t.genre}</td><td>{t.sourceProvider?<><span>{t.sourceProvider}</span><small className="rights-line">{t.licenseName||"License unavailable"} · {t.rightsVerified?"rights reviewed":"review needed"} · {t.playbackVerified?"playback verified":"playback unverified"}</small></>:<span className="draft-status">No verified source</span>}</td><td><span className={t.status==="published"?"published":"draft-status"}>{t.status}{t.sourceProvider&&(!t.rightsVerified||!t.playbackVerified)?" · unverified":""}</span></td><td><div className="row-menu"><button onClick={()=>open(t)} aria-label={`Edit ${t.name}`}><Settings size={15}/></button>{t.kind==="series"&&<button onClick={()=>setTab("series")} aria-label={`Manage seasons for ${t.name}`}><Clapperboard size={15}/></button>}<button onClick={()=>remove(t)} aria-label={`Delete ${t.name}`}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div></section>}
    {tab==="members"&&<section className="library-panel"><div className="library-toolbar"><label className="table-search"><Search size={16}/><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Search members"/></label></div><div className="table-wrap"><table><thead><tr><th>Member</th><th>Email</th><th>Registered</th><th>Status</th><th/></tr></thead><tbody>{members.map((m)=><tr key={String(m.id)}><td>{String(m.displayName||m.name)}</td><td>{String(m.email)}</td><td>{String(m.createdAt).slice(0,10)}</td><td><span className={m.disabled?"draft-status":"published"}>{m.disabled?"Disabled":"Active"}</span></td><td><button className="outline-button" onClick={async()=>{await api(`/api/admin/members/${m.id}`,{method:"PATCH",body:JSON.stringify({disabled:!m.disabled})});await load();onToast(m.disabled?"Member re-enabled":"Member disabled")}}>{m.disabled?"Enable":"Disable"}</button></td></tr>)}</tbody></table></div></section>}
    {tab==="series"&&<SeriesManager series={titles.filter(t=>t.kind==="series")} onToast={onToast}/>}
      </div>
    </div>
    {formOpen&&<TitleForm title={form} editing={Boolean(editing)} busy={formBusy} error={formError} setTitle={setForm} close={()=>setFormOpen(false)} submit={submit}/>}
  </main>
}
function DirectStreamPreview({url,type,onStarted}:{url:string;type:"file"|"hls";onStarted:()=>void}){
  const ref=useRef<HTMLVideoElement>(null);
  useEffect(()=>{
    const video=ref.current;if(!video||!url)return;
    let cancelled=false,hls:import("hls.js").default|null=null;
    if(type==="hls"){
      void import("hls.js").then(({default:Hls})=>{
        if(cancelled)return;
        if(Hls.isSupported()){
          hls=new Hls({enableWorker:true});hls.loadSource(url);hls.attachMedia(video);
          hls.on(Hls.Events.ERROR,(_event,data)=>{if(data.fatal)video.setAttribute("data-stream-error","true")});
        }else if(video.canPlayType("application/vnd.apple.mpegurl"))video.src=url;
        else video.setAttribute("data-stream-error","true");
      }).catch(()=>video.setAttribute("data-stream-error","true"));
      return()=>{cancelled=true;hls?.destroy()};
    }
    video.src=url;return()=>{video.pause();video.removeAttribute("src");video.load()};
  },[url,type]);
  return <video ref={ref} controls playsInline preload="metadata" className="native-player direct-preview-video" onPlay={onStarted} onError={()=>ref.current?.setAttribute("data-stream-error","true")}/>;
}
function DirectPlaybackImport({series,onToast,onImported}:{series:Title[];onToast:(v:string)=>void;onImported:()=>Promise<void>}){
  const [kind,setKind]=useState<"movie"|"episode">("episode"),[seriesId,setSeriesId]=useState(0),[seasons,setSeasons]=useState<Season[]>([]),[seasonId,setSeasonId]=useState(0),[episodeNumber,setEpisodeNumber]=useState("1");
  const [mediaUrl,setMediaUrl]=useState(""),[playbackType,setPlaybackType]=useState<"file"|"hls">("hls"),[name,setName]=useState(""),[genre,setGenre]=useState("Anime"),[year,setYear]=useState(String(new Date().getFullYear())),[duration,setDuration]=useState(""),[description,setDescription]=useState(""),[posterUrl,setPosterUrl]=useState(""),[backdropUrl,setBackdropUrl]=useState("");
  const [previewPlayed,setPreviewPlayed]=useState(false),[rightsConfirmed,setRightsConfirmed]=useState(false),[completeConfirmed,setCompleteConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  useEffect(()=>{if(!seriesId){setSeasons([]);setSeasonId(0);return}api<{seasons:Season[]}>("/api/admin/titles/"+seriesId+"/seasons").then(data=>{setSeasons(data.seasons);setSeasonId(data.seasons[0]?.id??0)}).catch(e=>setError(e instanceof Error?e.message:"Unable to load seasons"))},[seriesId]);
  const isUrl=/^https?:\/\//i.test(mediaUrl.trim()),isMovieValid=Boolean(name.trim()&&genre.trim()&&description.trim()&&Number(year)>=1888&&posterUrl.trim()&&backdropUrl.trim()),isEpisodeValid=Boolean(seriesId&&seasonId&&Number(episodeNumber)>0&&name.trim()&&posterUrl.trim());
  const canSave=Boolean(isUrl&&previewPlayed&&rightsConfirmed&&completeConfirmed&&(kind==="movie"?isMovieValid:isEpisodeValid)&&!busy);
  const reset=()=>{setMediaUrl("");setName("");setDescription("");setDuration("");setPosterUrl("");setBackdropUrl("");setPreviewPlayed(false);setRightsConfirmed(false);setCompleteConfirmed(false)};
  const save=async()=>{
    if(!canSave)return;setBusy(true);setError("");
    try{
      await api("/api/admin/providers/direct",{method:"POST",body:JSON.stringify({kind,playbackType,mediaUrl:mediaUrl.trim(),name,genre,year:Number(year),duration,description,posterUrl,backdropUrl,seasonId,episodeNumber:Number(episodeNumber),rightsConfirmed:true,playbackConfirmed:true,completenessConfirmed:true})});
      await onImported();onToast("Native stream saved as a draft. Publish it from Studio when ready.");reset();
    }catch(e){setError(e instanceof Error?e.message:"Unable to save this stream")}finally{setBusy(false)}
  };
  return <section className="provider-import official-import direct-import">
    <div className="provider-intro"><div><span className="eyebrow">LUMEN NATIVE PLAYBACK</span><h2>Add a video stream</h2><p>Paste a direct MP4/WebM file URL or an HLS .m3u8 stream. Lumen plays the media inside its own video player. YouTube and other webpage links are not supported here.</p></div><p className="provider-policy">The preview must start successfully before you can save. New entries are stored as drafts.</p></div>
    <div className="official-import-form">
      <label>Content type<select value={kind} onChange={e=>{setKind(e.target.value as typeof kind);reset()}}><option value="episode">Anime episode</option><option value="movie">Movie</option></select></label>
      <label>Stream format<select value={playbackType} onChange={e=>{setPlaybackType(e.target.value as "file"|"hls");setPreviewPlayed(false)}}><option value="hls">HLS stream (.m3u8)</option><option value="file">Direct video file (MP4 / WebM)</option></select></label>
      <label className="official-video-id">Direct media URL<input type="url" value={mediaUrl} onChange={e=>{setMediaUrl(e.target.value);setPreviewPlayed(false)}} placeholder="https://your-host/video/index.m3u8" required/></label>
      {kind==="episode"?<><label>Anime series<select value={seriesId} onChange={e=>setSeriesId(Number(e.target.value))}><option value={0}>Choose a series</option>{series.filter(s=>s.genre.toLowerCase().includes("anime")).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Season<select value={seasonId} onChange={e=>setSeasonId(Number(e.target.value))}><option value={0}>Choose a season</option>{seasons.map(s=><option key={s.id} value={s.id}>{s.title||("Season "+s.seasonNumber)}</option>)}</select></label><label>Episode number<input type="number" min="1" value={episodeNumber} onChange={e=>setEpisodeNumber(e.target.value)}/></label></>:<><label>Genre<input value={genre} onChange={e=>setGenre(e.target.value)} required/></label><label>Release year<input type="number" min="1888" value={year} onChange={e=>setYear(e.target.value)}/></label></>}
      <label className="official-field">Display title<input value={name} onChange={e=>setName(e.target.value)} maxLength={100} required/></label>
      <label className="official-field">Description<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={1200} rows={3}/></label>
      <label className="official-field">Runtime<input value={duration} onChange={e=>setDuration(e.target.value)} placeholder="Optional"/></label>
      <label className="official-field">{kind==="movie"?"Poster image URL":"Episode thumbnail URL"}<input type="url" value={posterUrl} onChange={e=>setPosterUrl(e.target.value)} placeholder="https://..." required/></label>
      {kind==="movie"&&<label className="official-field">Backdrop image URL<input type="url" value={backdropUrl} onChange={e=>setBackdropUrl(e.target.value)} placeholder="https://..." required/></label>}
    </div>
    {isUrl&&<div className="official-preview"><div className="official-preview-head"><div><span className="eyebrow">NATIVE PLAYBACK TEST</span><h3>Preview inside Lumen</h3></div><span className={previewPlayed?"published":"draft-status"}>{previewPlayed?"Playback started":"Not yet verified"}</span></div><DirectStreamPreview url={mediaUrl.trim()} type={playbackType} onStarted={()=>setPreviewPlayed(true)}/></div>}
    <div className="official-confirmations"><label className="provider-confirm"><input type="checkbox" checked={rightsConfirmed} onChange={e=>setRightsConfirmed(e.target.checked)}/><span>I have permission to use this direct stream in my personal Lumen library.</span></label><label className="provider-confirm"><input type="checkbox" checked={completeConfirmed} onChange={e=>setCompleteConfirmed(e.target.checked)}/><span>This is the complete movie or episode, not a trailer, clip, recap, or excerpt.</span></label><div className="provider-import-footer"><span>{previewPlayed?"Native video playback started. Ready to save.":"Start the video preview before saving."}</span><button className="primary-button" onClick={()=>void save()} disabled={!canSave}><Plus size={15}/>{busy?"Saving...":"Save native stream"}</button></div></div>
    {error&&<p className="provider-error" role="alert">{error}</p>}
  </section>
}
function TitleForm({title,editing,busy,error,setTitle,close,submit}:{title:Title;editing:boolean;busy:boolean;error:string;setTitle:(v:Title)=>void;close:()=>void;submit:(e:React.FormEvent)=>void}){
  const update=(key:keyof Title,value:string|number|boolean)=>setTitle({...title,[key]:value});
  return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&!busy&&close()}><div className="title-form-modal"><div className="form-modal-head"><div><span className="eyebrow">CONTENT STUDIO</span><h2>{editing?"Edit title":"Add to the library"}</h2><p>{editing?"Update the title details and save your changes.":"Create a persistent catalog entry. Playback is added and tested separately."}</p></div><button type="button" className="modal-close form-close" onClick={close} disabled={busy}><X size={19}/></button></div>
    <form onSubmit={submit}><section className="title-form-section"><h3>Title details</h3><div className="form-grid">
      <label className="form-wide">Title<input value={title.name} onChange={e=>update("name",e.target.value)} required maxLength={100} autoFocus/></label>
      <label>Content type<select value={title.kind} onChange={e=>update("kind",e.target.value)}><option value="movie">Movie</option><option value="series">Series / TV</option></select></label>
      <label>Release year<input type="number" value={title.year} onChange={e=>update("year",Number(e.target.value))} min="1888" max={new Date().getFullYear()+2} required/></label>
      <label>Genre<input value={title.genre} onChange={e=>update("genre",e.target.value)} placeholder="e.g. Anime, Action" required maxLength={50}/></label>
      <label>Age rating<select value={title.rating} onChange={e=>update("rating",e.target.value)}>{["Unrated","G","PG","PG-13","R","TV-Y","TV-PG","TV-14","TV-MA"].map(r=><option key={r}>{r}</option>)}</select></label>
      <label>Runtime<input value={title.duration} onChange={e=>update("duration",e.target.value)} placeholder="e.g. 24m or 1h 45m" maxLength={30}/></label>
      <label className="form-wide">Synopsis<textarea value={title.description} onChange={e=>update("description",e.target.value)} rows={4} required maxLength={1200} placeholder="A short description shown on the title page."/></label>
      <label className="form-wide">Cast and crew<input value={title.castCrew||""} onChange={e=>update("castCrew",e.target.value)} maxLength={600} placeholder="Optional"/></label>
    </div></section>
    <section className="title-form-section"><h3>Artwork and extras</h3><div className="form-grid">
      <label className="form-wide">Poster image URL<input type="url" value={title.posterUrl} onChange={e=>update("posterUrl",e.target.value)} required placeholder="https://..."/></label>
      <label className="form-wide">Backdrop image URL<input type="url" value={title.backdropUrl} onChange={e=>update("backdropUrl",e.target.value)} required placeholder="https://..."/></label>
      <label className="form-wide">Trailer URL <span className="form-optional">Optional</span><input type="url" value={title.trailerUrl} onChange={e=>update("trailerUrl",e.target.value)} placeholder="Official trailer link"/></label>
      <div className="artwork-previews form-wide">{title.posterUrl&&<div><span>Poster preview</span><img src={title.posterUrl} alt="Poster preview" onError={e=>{e.currentTarget.style.visibility="hidden"}}/></div>}{title.backdropUrl&&<div><span>Backdrop preview</span><img src={title.backdropUrl} alt="Backdrop preview" onError={e=>{e.currentTarget.style.visibility="hidden"}}/></div>}</div>
    </div></section>
    <section className="title-form-section"><h3>Publishing</h3><div className="form-grid">
      {editing&&<label>Status<select value={title.status} onChange={e=>update("status",e.target.value)}><option value="draft">Draft</option><option value="published">Published</option></select></label>}
      <label className="featured-check"><input type="checkbox" checked={title.featured} onChange={e=>update("featured",e.target.checked)}/><span><strong>Featured title</strong><small>Include in homepage rotation after playback is verified.</small></span></label>
    </div><p className="form-guidance">New titles are always saved as drafts. To make a title watchable, add a complete official video in <strong>Studio → Add playback</strong>, test it, then publish the episode and series.</p></section>
    {error&&<p className="provider-error form-error" role="alert">{error}</p>}
    <div className="form-footer"><span><Shield size={14}/>Only verified, authorized playback can be published.</span><button type="submit" className="primary-button" disabled={busy}>{busy?"Saving...":editing?"Save changes":"Save draft"}<ArrowRight size={16}/></button></div></form></div></div>
}function SeriesManager({series,onToast}:{series:Title[];onToast:(v:string)=>void}){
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

type GroupBuy={id:number;title:string;description:string;contentTarget:string;goalCents:number;currency:string;deadline:string|null;status:"open"|"closed";raisedCents:number;createdAt:string};

function WrappedPage(){return <main className="wrapped-placeholder"><span className="eyebrow">YOUR YEAR IN LUMEN</span><h1>Wrapped</h1><p>Your listening and viewing recap will live here. We have not launched Wrapped yet.</p><span className="wrapped-coming-soon">Coming soon</span></main>}
function GroupBuyPage(){
  const [campaigns,setCampaigns]=useState<GroupBuy[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState("");
  const [query,setQuery]=useState(""),[statusFilter,setStatusFilter]=useState("all"),[sortOrder,setSortOrder]=useState("newest");
  useEffect(()=>{api<{groupBuys:GroupBuy[]}>("/api/group-buys").then(data=>setCampaigns(data.groupBuys)).catch(reason=>setError(reason instanceof Error?reason.message:"Unable to load group buys")).finally(()=>setLoading(false))},[]);
  const money=(cents:number,currency:string)=>new Intl.NumberFormat("en-US",{style:"currency",currency}).format(cents/100);
  const openCount=campaigns.filter(item=>item.status==="open").length, closedCount=campaigns.length-openCount;
  const listedGoals=campaigns.reduce((total,item)=>total+item.goalCents,0);
  const filtered=campaigns.filter(item=>[item.title,item.description,item.contentTarget].join(" ").toLowerCase().includes(query.trim().toLowerCase())&&(statusFilter==="all"||item.status===statusFilter)).sort((a,b)=>sortOrder==="oldest"?new Date(a.createdAt).getTime()-new Date(b.createdAt).getTime():new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime());
  return <main className="group-buy-page">
    <header className="group-buy-hero"><span className="eyebrow">LUMEN COMMUNITY</span><h1>Group buys</h1><p>Community-backed goals for growing the Lumen library. Follow each campaign, see what it is working toward, and track its status.</p></header>
    <section className="group-buy-stats" aria-label="Group buy summary"><div><strong>{campaigns.length}</strong><span>Total campaigns</span></div><div><strong>{openCount}</strong><span>Open</span></div><div><strong>{closedCount}</strong><span>Closed</span></div><div><strong>{money(listedGoals,campaigns[0]?.currency||"USD")}</strong><span>Combined listed goals</span></div></section>
    <section className="group-buy-list"><div className="group-buy-section-heading"><div><span className="eyebrow">COMMUNITY FUNDING</span><h2>All group buys</h2></div><span className="group-buy-count">{filtered.length} of {campaigns.length} campaigns</span></div>
      <div className="group-buy-toolbar"><label className="group-buy-search"><Search size={16}/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search campaigns, targets, details" aria-label="Search group buys"/></label><label className="group-buy-filter"><span>Status</span><select value={statusFilter} onChange={event=>setStatusFilter(event.target.value)}><option value="all">All statuses</option><option value="open">Open</option><option value="closed">Closed</option></select></label><label className="group-buy-filter"><span>Sort</span><select value={sortOrder} onChange={event=>setSortOrder(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></label></div>
      {loading?<div className="group-buy-empty">Loading group buys...</div>:error?<div className="group-buy-empty" role="alert">{error}</div>:campaigns.length===0?<div className="group-buy-empty"><h3>No group buys yet</h3><p>When a campaign is created, its goal and details will appear here.</p></div>:filtered.length===0?<div className="group-buy-empty"><h3>No matching campaigns</h3><p>Try a different search or status filter.</p></div>:<div className="group-buy-table-wrap"><div className="group-buy-table-head"><span>Campaign</span><span>Target</span><span>Goal</span><span>Deadline</span><span>Status</span></div>{filtered.map(item=><article className="group-buy-row" key={item.id}><div className="group-buy-row-title"><strong>{item.title}</strong><span>{item.description||"No additional details provided."}</span></div><div className="group-buy-row-target">{item.contentTarget||"Library addition"}</div><div className="group-buy-row-goal">{money(item.goalCents,item.currency)}</div><div className="group-buy-row-date">{item.deadline?new Date(item.deadline+"T00:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}):"Not set"}</div><div><span className={"group-buy-status "+item.status}>{item.status==="open"?"Open":"Closed"}</span></div></article>)}</div>}
      <p className="group-buy-disclaimer">Campaigns are shown for information and transparency. Contributions are not available yet; Lumen does not collect or process payments on this page.</p>
    </section>
  </main>
}
function SkeletonHero(){return <div className="skeleton-hero"/>}
function EmptyState({title,detail}:{title:string;detail:string}){return <div className="empty-state"><span className="empty-mark"><Bookmark size={21}/></span><h2>{title}</h2><p>{detail}</p></div>}
type MediaLandingType="books"|"comics"|"audiobooks"|"podcasts";
const mediaLandingData={
  books:{eyebrow:"THE READING ROOM",title:"Stories worth settling into.",description:"A home for the books you love, the authors you follow, and the next story waiting on your shelf.",detail:"Build a personal reading library and keep every chapter within reach.",features:[["A library that feels like yours","Collect books, organize shelves, and keep your reading life in one place."],["Pick up where you left off","Keep your place across the books you are reading."],["Discover your next story","Explore genres, authors, and recommendations curated around your interests."]],tag:"A new chapter is on the way",icon:BookOpen,art:"books"},
  comics:{eyebrow:"PANELS, PAGES & STORIES",title:"Stories told in every frame.",description:"Explore illustrated storytelling, from ongoing comic series to complete graphic novels and collected editions.",detail:"A home for visual stories, memorable characters, and worlds worth getting lost in.",features:[["Follow your series","Keep up with the comic stories and characters you love."],["Discover graphic novels","Explore complete stories and collected editions across genres."],["Build your collection","Bring your favorite illustrated stories together on one shelf."]],tag:"A new way to read is coming",icon:BookOpen,art:"comics"},
  audiobooks:{eyebrow:"LISTEN YOUR WAY",title:"Great stories, without the page.",description:"Take your library with you. Audiobooks will bring full-length stories and performances into the Lumen listening experience.",detail:"A dedicated listening space for stories that move with you.",features:[["Your listening library","Keep your audiobooks together and easy to revisit."],["Seamless listening","Resume where you stopped and keep track of your progress."],["Made for life on the move","A focused player designed for listening at your pace."]],tag:"The next chapter is coming",icon:BookOpen,art:"audiobooks"},
  podcasts:{eyebrow:"THE CONVERSATION CONTINUES",title:"Ideas, voices, and stories.",description:"A dedicated home for the shows you follow, the conversations you love, and new voices worth discovering.",detail:"Follow your favorite shows and make every listen feel effortless.",features:[["Follow your shows","Keep the podcasts you love close and see new episodes in one place."],["A smarter queue","Save episodes for later and shape your own listening lineup."],["Discover new voices","Find conversations and series across the topics you care about."]],tag:"Something worth listening to is coming",icon:Film,art:"podcasts"}
};

function BookInfoPage(){
 const {slug}=useParams(),navigate=useNavigate(),builtin=LUMEN_BOOKS.find(item=>item.slug===slug);
 const [uploaded,setUploaded]=useState<any>(null),[loading,setLoading]=useState(!builtin);
 const [reviews,setReviews]=useState<any[]>([]),[reviewSummary,setReviewSummary]=useState({average:0,count:0}),[reviewsLoading,setReviewsLoading]=useState(true);
 const [comment,setComment]=useState(""),[rating,setRating]=useState(0),[showRating,setShowRating]=useState(true),[posting,setPosting]=useState(false),[reviewError,setReviewError]=useState("");
 const [viewer,setViewer]=useState<any>(null),[shareOpen,setShareOpen]=useState(false),[shareUsername,setShareUsername]=useState(""),[shareResults,setShareResults]=useState<any[]>([]),[shareFriends,setShareFriends]=useState<any[]>([]),[shareRecipient,setShareRecipient]=useState<any>(null),[shareSearching,setShareSearching]=useState(false),[shareBusy,setShareBusy]=useState(false),[shareError,setShareError]=useState(""),[adminOverride,setAdminOverride]=useState<any>(null),[editionVisibility,setEditionVisibility]=useState("public"),[accessDenied,setAccessDenied]=useState(false);
 const [editOpen,setEditOpen]=useState(false),[adminSaving,setAdminSaving]=useState(false),[adminError,setAdminError]=useState(""),[coverFile,setCoverFile]=useState<File|null>(null);
 const [adminForm,setAdminForm]=useState({title:"",author:"",genre:"",description:""}),[editingReviewId,setEditingReviewId]=useState<number|null>(null),[editingReviewText,setEditingReviewText]=useState(""),[adminBusy,setAdminBusy]=useState(false);
 useEffect(()=>{fetch("/api/me").then(r=>r.ok?r.json():null).then(d=>setViewer(d?.user||null)).catch(()=>setViewer(null))},[]);
 useEffect(()=>{let active=true;setAccessDenied(false);setAdminOverride(null);fetch("/api/books/"+encodeURIComponent(slug||"")+"/metadata",{credentials:"same-origin"}).then(async response=>{if(response.status===404)return null;if(!response.ok)return null;return response.json()}).then(data=>{if(!active||!data)return;setEditionVisibility(data.visibility||"public");setAdminOverride(data.override||null)}).catch(()=>{});return()=>{active=false}},[slug]);
 useEffect(()=>{if(builtin){setUploaded(null);setLoading(false);return}let active=true;setLoading(true);fetch("/api/reading-library/"+encodeURIComponent(slug||"")).then(async r=>{if(r.ok)return r.json();const own=await fetch("/api/library/uploads/"+encodeURIComponent(slug||""),{credentials:"same-origin"});if(own.ok)return own.json();const legacy=await fetch("/api/books/custom/"+encodeURIComponent(slug||""),{credentials:"same-origin"});if(legacy.ok)return legacy.json();throw new Error("not found")}).then(d=>{if(active)setUploaded(d.book||d.item||d)}).catch(()=>{if(active)setUploaded(null)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[slug,builtin?.slug]);
 const loadReviews=useCallback(async()=>{setReviewsLoading(true);try{const response=await fetch("/api/books/"+encodeURIComponent(slug||"")+"/reviews",{credentials:"same-origin"});if(!response.ok)throw new Error("Unable to load reader reviews.");const data=await response.json();setReviews(data.reviews||[]);setReviewSummary(data.summary||{average:0,count:0})}catch{setReviews([]);setReviewSummary({average:0,count:0})}finally{setReviewsLoading(false)}},[slug]);
 useEffect(()=>{void loadReviews()},[loadReviews]);
 useEffect(()=>{if(!shareOpen)return;const q=shareUsername.trim();if(q.length<2){setShareResults([]);setShareSearching(false);return}let active=true;setShareSearching(true);const timer=window.setTimeout(()=>{fetch("/api/books/"+encodeURIComponent(slug||"")+"/share/recipients?q="+encodeURIComponent(q),{credentials:"same-origin"}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"Unable to search members.");return d}).then(d=>{if(active)setShareResults(d.users||[])}).catch(()=>{if(active)setShareResults([])}).finally(()=>{if(active)setShareSearching(false)});},250);return()=>{active=false;window.clearTimeout(timer)}},[shareUsername,shareOpen,slug]);
 const submitReview=async(e:React.FormEvent)=>{e.preventDefault();if(!viewer){setReviewError("Sign in to leave a comment.");return}if(!comment.trim()){setReviewError("Write a comment before posting.");return}setPosting(true);setReviewError("");try{const response=await fetch("/api/books/"+encodeURIComponent(slug||"")+"/reviews",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({comment:comment.trim(),rating:rating||null,showRating})});const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to post your comment.");setComment("");setRating(0);await loadReviews()}catch(error){setReviewError(error instanceof Error?error.message:"Unable to post your comment.")}finally{setPosting(false)}};
 if(loading)return <main className="reading-info-page"><div className="reader-loading"><span className="reader-loader"/><p>Loading edition details…</p></div></main>;
 if(accessDenied||(!builtin&&!uploaded))return <main className="reading-info-page"><EmptyState title="Book not found" detail="This edition is not available in your library."/><Link to="/books">Back to Books</Link></main>;
 const item:any={...(builtin||uploaded||{}),...(adminOverride||{})},title=item.title,author=item.author||item.creator||"Unknown author",description=item.description||"A reading edition in the Lumen library.",genre=item.genre||"Book",cover=adminOverride?.coverUrl||item.coverUrl||(builtin?"https://www.gutenberg.org/cache/epub/"+builtin.id+"/pg"+builtin.id+".cover.medium.jpg":"");
 const privateEdition=editionVisibility==="private"||(!builtin&&item.visibility==="private"),isAdmin=viewer?.role==="admin";
 const openAdminEditor=()=>{setAdminForm({title,author,genre,description});setCoverFile(null);setAdminError("");setEditOpen(true)};
 const saveAdminDetails=async(e:React.FormEvent)=>{e.preventDefault();setAdminSaving(true);setAdminError("");try{const response=await fetch("/api/admin/books/"+encodeURIComponent(slug||""),{method:"PATCH",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(adminForm)});const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to update book details.");if(coverFile){const coverResponse=await fetch("/api/admin/books/"+encodeURIComponent(slug||"")+"/cover",{method:"POST",credentials:"same-origin",headers:{"Content-Type":coverFile.type},body:coverFile});const coverData=await coverResponse.json();if(!coverResponse.ok)throw new Error(coverData.error||"Details saved, but the cover could not be uploaded.");setAdminOverride((v:any)=>({...v,...adminForm,coverUrl:coverData.coverUrl}));setUploaded((v:any)=>v?({...v,...adminForm,coverUrl:coverData.coverUrl}):v)}else{setAdminOverride((v:any)=>({...v,...adminForm}));setUploaded((v:any)=>v?({...v,...adminForm}):v)}setEditOpen(false)}catch(error){setAdminError(error instanceof Error?error.message:"Unable to save changes.")}finally{setAdminSaving(false)}};
 const openBookShare=async()=>{setShareOpen(true);setShareError("");setShareUsername("");setShareRecipient(null);setShareResults([]);try{const data=await fetch("/api/social/requests",{credentials:"same-origin"}).then(r=>r.json());setShareFriends(data.friends||[])}catch{setShareFriends([])}};

 const sendBookShare=async(e:React.FormEvent)=>{e.preventDefault();if(!viewer){setShareError("Sign in to share this book.");return}if(!shareRecipient){setShareError("Choose a Lumen member first.");return}setShareBusy(true);setShareError("");try{const response=await fetch("/api/books/"+encodeURIComponent(slug||"")+"/share",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({recipientId:shareRecipient.id})});const responseText=await response.text();let data:any={};if(responseText.trim()){try{data=JSON.parse(responseText)}catch{throw new Error("The server returned an invalid response (HTTP "+response.status+"). Please try again.")}}if(!response.ok)throw new Error(data.error||"Unable to send this share request (HTTP "+response.status+").");setShareOpen(false);setShareRecipient(null);setShareUsername("")}catch(error){setShareError(error instanceof Error?error.message:"Unable to send this share request.")}finally{setShareBusy(false)}};
 const toggleBookVisibility=async()=>{const next=privateEdition?"public":"private";setAdminBusy(true);try{const response=await fetch("/api/admin/books/"+encodeURIComponent(slug||"")+"/visibility",{method:"PATCH",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({visibility:next,title,author,genre,description})});const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to change visibility.");setEditionVisibility(data.visibility);setUploaded((v:any)=>v?({...v,visibility:data.visibility}):v)}catch(error){setAdminError(error instanceof Error?error.message:"Unable to change visibility.")}finally{setAdminBusy(false)}};
 const saveAdminComment=async(review:any)=>{setAdminBusy(true);try{const response=await fetch("/api/admin/books/"+encodeURIComponent(slug||"")+"/comments/"+review.id,{method:"PATCH",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({comment:editingReviewText,rating:review.adminRating??review.rating,showRating:review.showRating})});const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to update comment.");setEditingReviewId(null);await loadReviews()}catch(error){setReviewError(error instanceof Error?error.message:"Unable to update comment.")}finally{setAdminBusy(false)}};
 const removeAdminComment=async(review:any)=>{if(!window.confirm("Remove this comment from the book? This cannot be undone."))return;setAdminBusy(true);try{const response=await fetch("/api/admin/books/"+encodeURIComponent(slug||"")+"/comments/"+review.id,{method:"DELETE",credentials:"same-origin"});const data=await response.json();if(!response.ok)throw new Error(data.error||"Unable to remove comment.");await loadReviews()}catch(error){setReviewError(error instanceof Error?error.message:"Unable to remove comment.")}finally{setAdminBusy(false)}};
 return <main className="reading-info-page"><div className="book-detail-topbar"><Link className="reading-info-back" to="/books"><ArrowLeft size={16}/>Back to Books</Link>{isAdmin&&<div className="book-admin-toolbar"><span className={"book-admin-visibility "+(privateEdition?"is-private":"is-public")}>{privateEdition?"Private":"Public"}</span><button type="button" className="book-admin-secondary" onClick={openAdminEditor}>Edit details</button><button type="button" className="book-admin-primary" disabled={adminBusy} onClick={toggleBookVisibility}>{adminBusy?"Saving…":privateEdition?"Make public":"Make private"}</button></div>}</div>{isAdmin&&editOpen&&<form className="book-admin-editor" onSubmit={saveAdminDetails}><div className="book-admin-editor-heading"><div><span className="eyebrow">CATALOG MANAGEMENT</span><h2>Edit book details</h2><p>Update the public-facing information and artwork for this edition.</p></div><button type="button" className="book-admin-close" onClick={()=>setEditOpen(false)} aria-label="Close editor">×</button></div><div className="book-admin-fields"><label>Title<input required maxLength={140} value={adminForm.title} onChange={e=>setAdminForm(v=>({...v,title:e.target.value}))}/></label><label>Author<input required maxLength={120} value={adminForm.author} onChange={e=>setAdminForm(v=>({...v,author:e.target.value}))}/></label><label>Genre<input maxLength={80} value={adminForm.genre} onChange={e=>setAdminForm(v=>({...v,genre:e.target.value}))}/></label><label className="book-admin-description">Description<textarea rows={4} maxLength={1200} value={adminForm.description} onChange={e=>setAdminForm(v=>({...v,description:e.target.value}))}/></label><label className="book-admin-cover-upload">Cover image<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setCoverFile(e.target.files?.[0]||null)}/><small>JPG, PNG or WebP · up to 8 MB</small></label></div>{adminError&&<p className="book-review-error">{adminError}</p>}<div className="book-admin-editor-actions"><button type="button" className="book-admin-secondary" onClick={()=>setEditOpen(false)}>Cancel</button><button type="submit" className="book-admin-primary" disabled={adminSaving}>{adminSaving?"Saving changes…":"Save changes"}</button></div></form>}<section className="reading-info-hero reading-info-book-hero"><div className="reading-info-cover">{cover?<img src={cover} alt={title+" cover"}/>:<div className="private-edition-cover"><span>PERSONAL EDITION</span><strong>{title}</strong><small>{author}</small></div>}</div><div className="reading-info-copy"><span className="eyebrow">BOOK DETAILS</span><h1>{title}</h1><p className="reading-info-byline">{author}</p><div className="reading-info-tags"><span>{genre}</span><span>{builtin?"Free classic edition":item.visibility==="public"?"Community edition":"Private edition"}</span>{builtin&&<span>Project Gutenberg</span>}</div><p className="reading-info-description">{description}</p><div className="reading-info-facts"><div><span>FORMAT</span><strong>{builtin?"Web edition":"PDF edition"}</strong></div><div><span>SOURCE</span><strong>{builtin?"Project Gutenberg":item.visibility==="public"?"Lumen community":"Your private library"}</strong></div><div><span>ACCESS</span><strong>{builtin||item.visibility==="public"?"Public":"Private"}</strong></div></div><div className="book-detail-actions"><button className="primary-button" type="button" onClick={()=>navigate("/read/"+slug)}><BookOpen size={17}/>Start reading</button><button className="book-share-button" type="button" onClick={()=>void openBookShare()}><ArrowUpRight size={16}/>Share</button></div>{shareOpen&&<div className="book-share-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShareOpen(false)}}><form className="book-share-dialog" onSubmit={sendBookShare}><button type="button" className="book-share-close" aria-label="Close share dialog" onClick={()=>setShareOpen(false)}><X size={18}/></button><span className="eyebrow">PRIVATE BOOK SHARING</span><h2>Share this book</h2><p>Send a private access request to another Lumen member. They must accept before the book appears in their Library.</p><div className="book-share-recipient-field"><label htmlFor="book-share-username">Lumen username</label><input id="book-share-username" type="text" autoComplete="off" value={shareUsername} onChange={e=>{setShareUsername(e.target.value);setShareRecipient(null)}} placeholder="Start typing a username…"/>{shareRecipient&&<div className="book-share-selected"><span className="book-share-recipient-avatar">{(shareRecipient.displayName||"L").charAt(0).toUpperCase()}</span><span><strong>{shareRecipient.displayName}</strong><small>Selected recipient</small></span><button type="button" onClick={()=>setShareRecipient(null)} aria-label="Remove selected recipient">Change</button></div>}{!shareRecipient&&shareUsername.trim().length>=2&&<div className="book-share-results">{shareSearching?<p>Checking Lumen accounts…</p>:shareResults.length?shareResults.map(member=><button type="button" key={member.id} onClick={()=>setShareRecipient(member)}><span className="book-share-recipient-avatar">{(member.displayName||"L").charAt(0).toUpperCase()}</span><span><strong>{member.displayName}</strong><small>@{member.username}</small></span></button>):<p>No Lumen account found with that username.</p>}</div>}</div>{shareFriends.length>0&&<div className="book-share-friends"><div className="book-share-subheading">YOUR FRIENDS <span>{shareFriends.length}</span></div><div className="book-share-friend-list">{shareFriends.map(friend=><button type="button" key={friend.id} className={shareRecipient?.id===friend.id?"selected":""} onClick={()=>{setShareRecipient(friend);setShareUsername(friend.username||"")}}><span className="book-share-recipient-avatar">{(friend.displayName||"L").charAt(0).toUpperCase()}</span><span><strong>{friend.displayName}</strong><small>@{friend.username}</small></span></button>)}</div></div>}{shareError&&<p className="book-review-error" role="alert">{shareError}</p>}<div className="book-share-dialog-actions"><button type="button" className="book-admin-secondary" onClick={()=>setShareOpen(false)}>Cancel</button><button type="submit" className="book-admin-primary" disabled={shareBusy||!viewer||!shareRecipient}>{shareBusy?"Sending…":"Send request"}</button></div></form></div>}</div></section>
 <section className="book-community-section"><div className="book-community-heading"><div><span className="eyebrow">READER COMMUNITY</span><h2>Ratings & comments</h2><p>See what readers think and share your own thoughts.</p></div><div className="book-rating-summary"><strong>{reviewSummary.count?reviewSummary.average.toFixed(1):"—"}</strong><span className="book-rating-stars">{[1,2,3,4,5].map(n=><span key={n} className={n<=Math.round(reviewSummary.average)?"book-star-filled":"book-star-empty"}>★</span>)}</span><small>{reviewSummary.count} {reviewSummary.count===1?"rating":"ratings"}</small></div></div>
 {privateEdition&&!isAdmin?<div className="book-reviews-private">Comments and ratings are available on public editions. This private copy is only visible in your personal library.</div>:<>{!privateEdition&&<form className="book-review-form" onSubmit={submitReview}><div className="book-review-form-top"><div><strong>Leave a comment</strong><span>Your review helps other readers discover their next book.</span></div>{viewer&&<span className="book-review-as">Posting as {viewer.displayName||viewer.name}</span>}</div><label className="book-rating-label">Your rating <span>Optional</span></label><div className="book-rating-picker" role="radiogroup" aria-label="Your rating">{[1,2,3,4,5].map(n=><button key={n} type="button" aria-label={n+" stars"} aria-pressed={rating===n} onClick={()=>setRating(rating===n?0:n)}><span className={n<=rating?"book-star-filled":"book-star-empty"}>★</span></button>)}<span>{rating?rating+" out of 5":"No rating selected"}</span></div><textarea className="book-review-input" value={comment} onChange={e=>setComment(e.target.value)} placeholder="Share your thoughts about this book…" maxLength={1600} rows={4}/><div className="book-review-form-bottom"><label className="book-review-show-rating"><input type="checkbox" checked={showRating} onChange={e=>setShowRating(e.target.checked)}/>Show my rating with my comment</label><button className="primary-button" type="submit" disabled={posting||!viewer}>{posting?"Posting…":"Post comment"}</button></div>{!viewer&&<p className="book-review-signin">Sign in to rate and comment on this book.</p>}{reviewError&&<p className="book-review-error">{reviewError}</p>}</form>}
 <div className="book-reviews-list">{reviewsLoading?<div className="book-reviews-empty">Loading comments…</div>:reviews.length===0?<div className="book-reviews-empty">No comments yet. Be the first to share what you think.</div>:reviews.map(review=><article className="book-review-card" key={review.id}><Link className="book-review-avatar" to={"/profile/"+review.userId} aria-label={"View "+review.displayName+"'s profile"}>{review.avatar&&/^https?:\/\//i.test(review.avatar)?<img src={review.avatar} alt=""/>:<span>{(review.displayName||"L").charAt(0).toUpperCase()}</span>}</Link><div className="book-review-content"><div className="book-review-meta"><Link to={"/profile/"+review.userId} className="book-review-author">{review.displayName}</Link><time>{new Date(review.createdAt).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}</time></div>{review.showRating&&review.rating&&<div className="book-review-rating" aria-label={review.rating+" out of 5 stars"}>{[1,2,3,4,5].map(n=><span key={n} className={n<=review.rating?"book-star-filled":"book-star-empty"}>★</span>)}</div>}{editingReviewId===review.id?<div className="book-admin-comment-editor"><textarea value={editingReviewText} onChange={e=>setEditingReviewText(e.target.value)} maxLength={1600} rows={3}/><div><button type="button" className="book-admin-secondary" onClick={()=>setEditingReviewId(null)}>Cancel</button><button type="button" className="book-admin-primary" disabled={adminBusy||!editingReviewText.trim()} onClick={()=>saveAdminComment(review)}>Save comment</button></div></div>:<p>{review.comment}</p>}{isAdmin&&<div className="book-review-admin-actions"><button type="button" onClick={()=>{setEditingReviewId(review.id);setEditingReviewText(review.comment)}}>Edit comment</button><button type="button" className="is-danger" disabled={adminBusy} onClick={()=>removeAdminComment(review)}>Remove</button></div>}</div></article>)}</div></>}</section></main>;
}
function VisualEditionInfoPage({collection}:{collection:"manga"|"comics"}){
 const {slug}=useParams(),navigate=useNavigate(),manga=collection==="manga",editions=manga?MANGA_EDITIONS:COMIC_EDITIONS,builtin=editions.find(item=>item.slug===slug);
 const [uploaded,setUploaded]=useState<any>(null),[loading,setLoading]=useState(!builtin);
 useEffect(()=>{if(builtin){setUploaded(null);setLoading(false);return}let active=true;fetch("/api/reading-library/"+encodeURIComponent(slug||"")).then(async r=>{if(r.ok)return r.json();const own=await fetch("/api/library/uploads/"+encodeURIComponent(slug||""),{credentials:"same-origin"});if(own.ok)return own.json();throw new Error("not found")}).then(d=>{if(active)setUploaded(d.item||d)}).catch(()=>{if(active)setUploaded(null)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[slug,builtin?.slug]);
 const back=manga?"/manga":"/comics",read=(manga?"/manga/read/":"/comic/")+slug;
 if(loading)return <main className="reading-info-page"><div className="reader-loading"><span className="reader-loader"/><p>Loading edition details…</p></div></main>;
 if(!builtin&&!uploaded)return <main className="reading-info-page"><EmptyState title="Edition not found" detail="This edition is not available in your library."/><Link to={back}>Back to {manga?"Manga":"Comics"}</Link></main>;
 const item:any=builtin||uploaded,title=item.title,creator=item.creator||item.author||"Unknown creator",description=item.description||"An illustrated edition in the Lumen library.",genre=item.genre|| (manga?"Manga":"Comics"),cover=item.cover||item.coverUrl||"";
 return <main className="reading-info-page"><Link className="reading-info-back" to={back}><ArrowLeft size={16}/>Back to {manga?"Manga":"Comics"}</Link><section className="reading-info-hero"><div className="reading-info-cover">{cover?<img src={cover} alt={title+" cover"}/>:<div className="private-edition-cover"><span>PERSONAL EDITION</span><strong>{title}</strong><small>{creator}</small></div>}</div><div className="reading-info-copy"><span className="eyebrow">{manga?"MANGA DETAILS":"COMIC DETAILS"}</span><h1>{title}</h1><p className="reading-info-byline">{creator}{item.year?" · "+item.year:""}</p><div className="reading-info-tags"><span>{genre}</span><span>{item.licenseLabel||item.sourceLabel||(item.visibility==="public"?"Community edition":builtin?"Archival edition":"Private edition")}</span></div><p className="reading-info-description">{description}</p><div className="reading-info-facts"><div><span>FORMAT</span><strong>{item.pdf?"PDF edition":item.pages?.length?"Page archive":"PDF edition"}</strong></div><div><span>SOURCE</span><strong>{item.sourceLabel||(item.visibility==="public"?"Lumen community":"Your private library")}</strong></div><div><span>RIGHTS</span><strong>{item.licenseLabel||(builtin?"See source record":item.visibility==="public"?"Published edition":"Private copy")}</strong></div></div><button className="primary-button" type="button" onClick={()=>navigate(read)}><BookOpen size={17}/>Start reading</button></div></section></main>;
}

function WizardReader(){
 const {slug}=useParams();
 const book=LUMEN_BOOKS.find(item=>item.slug===slug);
 const [uploadedBook,setUploadedBook]=useState<UploadedBook|null>(null),[customBookLoading,setCustomBookLoading]=useState(false);
 useEffect(()=>{if(book||!slug){setUploadedBook(null);return}let active=true;setCustomBookLoading(true);fetch("/api/reading-library/"+encodeURIComponent(slug)).then(async response=>{if(response.ok)return response.json();const privateResponse=await fetch("/api/library/uploads/"+encodeURIComponent(slug),{credentials:"same-origin"});if(privateResponse.ok){const own=await privateResponse.json();return {...(own.book||own.item||own),_memberLibrary:true}}const legacyResponse=await fetch("/api/books/custom/"+encodeURIComponent(slug),{credentials:"same-origin"});if(!legacyResponse.ok)throw new Error("not found");return legacyResponse.json()}).then(data=>{if(active)setUploadedBook(data.book||data.item||data)}).catch(()=>{if(active)setUploadedBook(null)}).finally(()=>{if(active)setCustomBookLoading(false)});return()=>{active=false}},[slug,book?.slug]);
 const [html,setHtml]=useState(""),[error,setError]=useState(""),[retryCount,setRetryCount]=useState(0),[fontSize,setFontSize]=useState(19),[theme,setTheme]=useState<"paper"|"night"|"sepia">("paper"),[tocOpen,setTocOpen]=useState(false),[progress,setProgress]=useState(0),[chapters,setChapters]=useState<{id:string;title:string}[]>([]);
 const frame=useRef<HTMLIFrameElement|null>(null);
 const progressKey="lumen-book-progress-"+(book?.id??"unknown");
 useEffect(()=>{if(!book)return;let active=true;setHtml("");setError("");fetch("/api/books/"+book.id).then(r=>{if(!r.ok)throw new Error("This book is temporarily unavailable. Please try again.");return r.text()}).then(raw=>{if(!active)return;const parsed=new DOMParser().parseFromString(raw,"text/html");parsed.querySelectorAll("script,style,link[rel=stylesheet],#pg-footer,.pg-boilerplate").forEach(el=>el.remove());parsed.querySelectorAll("[style]").forEach(el=>el.removeAttribute("style"));parsed.querySelectorAll("img").forEach(img=>{img.removeAttribute("width");img.removeAttribute("height");img.setAttribute("loading","lazy")});const content=parsed.body?.innerHTML||"";const base="https://www.gutenberg.org/cache/epub/"+book.id+"/";const doc='<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><base href="'+base+'"><style>'+readerCss+'</style></head><body data-reader-theme="paper"><main class="lumen-book-content">'+content+'</main></body></html>';setHtml(doc)}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Unable to open this book.")});return()=>{active=false}},[book?.id,retryCount]);
 useEffect(()=>{const d=frame.current?.contentDocument;if(!d)return;d.body.dataset.readerTheme=theme;d.documentElement.style.setProperty("--reader-font-size",fontSize+"px")},[fontSize,theme,html]);
 const jumpTo=(id:string)=>{const target=frame.current?.contentDocument?.getElementById(id);if(target){target.scrollIntoView({behavior:"smooth",block:"start"});setTocOpen(false)}};
 const retry=()=>{if(!book)return;setError("");setHtml("");setRetryCount(v=>v+1);};
 if(!book&&uploadedBook)return <main className="wizard-reader uploaded-book-reader"><header className="wizard-reader-bar"><Link to="/books" className="reader-back"><ArrowLeft size={17}/><span>Library</span></Link><div className="reader-book-heading"><strong>{uploadedBook.title}</strong><span>{uploadedBook.author}</span></div><span className="uploaded-book-private-label">{(uploadedBook as any).visibility==="public"?"LUMEN EDITION":"PRIVATE COPY"}</span></header><NativePdfReader title={uploadedBook.title} pdfUrl={(uploadedBook as any).visibility==="public"?"/api/reading-library/"+encodeURIComponent(uploadedBook.slug)+"/file":(uploadedBook as any)._memberLibrary?"/api/library/uploads/"+encodeURIComponent(uploadedBook.slug)+"/file":"/api/books/custom/"+encodeURIComponent(uploadedBook.slug)+"/file"} direction="ltr"/></main>;
 if(!book&&customBookLoading)return <main className="catalog-page"><div className="reader-loading"><span className="reader-loader"/><p>Opening your personal book…</p></div></main>;
 if(!book)return <main className="catalog-page"><EmptyState title="Book not found" detail="This title is not in the Lumen library yet."/><Link to="/books">Back to Books</Link></main>;
 return <main className="wizard-reader"><header className="wizard-reader-bar"><Link to="/books" className="reader-back"><ArrowLeft size={17}/><span>Library</span></Link><div className="reader-book-heading"><strong>{book.title}</strong><span>{book.author}</span></div><div className="reader-tools"><button type="button" className={tocOpen?"reader-tool-active":""} onClick={()=>setTocOpen(v=>!v)} aria-label="Open table of contents" title="Contents"><BookOpen size={17}/></button><span className="reader-tool-divider"/><button type="button" onClick={()=>setFontSize(v=>Math.max(15,v-1))} aria-label="Decrease text size">A−</button><button type="button" onClick={()=>setFontSize(v=>Math.min(27,v+1))} aria-label="Increase text size">A+</button><select value={theme} onChange={e=>setTheme(e.target.value as typeof theme)} aria-label="Reading theme"><option value="paper">Paper</option><option value="sepia">Sepia</option><option value="night">Night</option></select></div></header><div className="reader-progress"><span style={{width:progress+"%"}}/></div>{tocOpen&&<aside className="reader-toc"><div className="reader-toc-heading"><div><span>YOUR BOOK</span><strong>Contents</strong></div><button type="button" onClick={()=>setTocOpen(false)} aria-label="Close contents"><X size={18}/></button></div><div className="reader-toc-list">{chapters.length?chapters.map((chapter,index)=><button type="button" key={chapter.id} onClick={()=>jumpTo(chapter.id)}><span>{String(index+1).padStart(2,"0")}</span>{chapter.title}</button>):<p>Preparing contents…</p>}</div><a href={"https://www.gutenberg.org/ebooks/"+book.id} target="_blank" rel="noreferrer">Edition details · Project Gutenberg</a></aside>}<section className="reader-canvas">{error?<div className="reader-error"><BookOpen size={28}/><h2>We couldn't open this book.</h2><p>{error}</p><button type="button" onClick={retry}>Try again</button></div>:html?<iframe ref={frame} title={book.title+" reader"} srcDoc={html} onLoad={()=>{const win=frame.current?.contentWindow,d=frame.current?.contentDocument;if(!win||!d)return;const root=d.documentElement;const saved=Number(localStorage.getItem(progressKey)||0);if(saved>0)win.scrollTo(0,saved);const headings=Array.from(d.querySelectorAll("h1,h2,h3,h4")).filter(el=>{const t=(el.textContent||"").trim();return t.length>2&&t.length<120&&!/project gutenberg|table of contents/i.test(t)});setChapters(headings.map((el,index)=>{if(!el.id)el.id="lumen-heading-"+index;return{id:el.id,title:(el.textContent||"").trim().replace(/\s+/g," ")}}));const update=()=>{const max=Math.max(root.scrollHeight-win.innerHeight,0),top=win.scrollY||root.scrollTop||0;const p=max>0?Math.min(100,Math.round(top/max*100)):0;setProgress(p);localStorage.setItem(progressKey,String(top))};win.addEventListener("scroll",update,{passive:true});update()}}/>:<div className="reader-loading"><span className="reader-loader"/><p>Preparing your reading experience</p></div>}</section><footer className="reader-footer"><span>FREE CLASSIC EDITION · PROJECT GUTENBERG</span><span>{progress}% read</span></footer></main>;
}
const readerCss=`*{box-sizing:border-box}html{min-height:100%;background:#1b2029;scroll-behavior:smooth}body{margin:0!important;padding:34px 18px 90px!important;background:#1b2029!important;color:#25272b!important;font-family:Georgia,"Iowan Old Style","Palatino Linotype",serif!important;font-size:var(--reader-font-size,19px)!important;line-height:1.85!important;overflow-wrap:break-word}body[data-reader-theme="sepia"]{background:#29251f!important;color:#332c22!important}body[data-reader-theme="night"]{background:#171a20!important;color:#dedbd3!important}.lumen-book-content{position:relative;width:min(100%,760px);min-height:calc(100vh - 70px);margin:0 auto;padding:clamp(38px,7vw,82px) clamp(24px,8vw,88px) 100px;background:#fbf8f1;color:#292a2c;box-shadow:0 18px 65px #0005;border:1px solid #ffffff18}.lumen-book-content h1,.lumen-book-content h2,.lumen-book-content h3,.lumen-book-content h4{font-family:Georgia,"Iowan Old Style",serif!important;color:#24272c!important;line-height:1.3!important;font-weight:600!important;letter-spacing:-.025em!important;text-align:center!important;margin:2.2em 0 .9em!important;scroll-margin-top:24px}.lumen-book-content h1{font-size:2em!important}.lumen-book-content h2{font-size:1.55em!important}.lumen-book-content h3{font-size:1.25em!important}.lumen-book-content p{margin:0 0 1.25em!important;text-align:justify!important;text-indent:1.25em}.lumen-book-content h1+p,.lumen-book-content h2+p,.lumen-book-content h3+p,.lumen-book-content p:first-of-type{ text-indent:0}.lumen-book-content img{display:block!important;width:auto!important;max-width:100%!important;height:auto!important;max-height:75vh!important;object-fit:contain!important;margin:2.1em auto!important;float:none!important}.lumen-book-content a{color:#53677f!important;text-decoration-color:#aab6c5!important;text-underline-offset:3px}.lumen-book-content hr{width:35%;margin:3em auto;border:0;border-top:1px solid #d7d0c4}.lumen-book-content blockquote{margin:1.8em 0!important;padding:0 0 0 1.2em!important;border-left:2px solid #c7bdad!important;color:inherit}.lumen-book-content table{display:block;max-width:100%;overflow-x:auto}.lumen-book-content pre{white-space:pre-wrap;overflow-wrap:anywhere}.lumen-book-content .figcenter,.lumen-book-content .figleft,.lumen-book-content .figright{float:none!important;text-align:center!important;margin:2em auto!important}.lumen-book-content .caption,.lumen-book-content .figcaption{font-size:.8em;color:#777;text-align:center}.lumen-book-content .pg-header,.lumen-book-content .pg-boilerplate{display:none!important}body[data-reader-theme="sepia"] .lumen-book-content{background:#f1e6d2;color:#40372b;box-shadow:0 18px 65px #0007}body[data-reader-theme="night"] .lumen-book-content{background:#20252e;color:#dedbd3;box-shadow:0 18px 65px #0007}body[data-reader-theme="night"] .lumen-book-content h1,body[data-reader-theme="night"] .lumen-book-content h2,body[data-reader-theme="night"] .lumen-book-content h3,body[data-reader-theme="night"] .lumen-book-content h4{color:#f0eee8!important}body[data-reader-theme="night"] .lumen-book-content a{color:#b9c9df!important}@media(max-width:600px){body{padding:12px 0 40px!important;font-size:var(--reader-font-size,18px)!important;line-height:1.78!important}.lumen-book-content{width:100%;min-height:calc(100vh - 52px);padding:42px 23px 76px;border-left:0;border-right:0;box-shadow:none}.lumen-book-content h1{font-size:1.65em!important}.lumen-book-content h2{font-size:1.38em!important}.lumen-book-content p{text-align:left!important;text-indent:1em}.lumen-book-content img{max-height:58vh!important;margin:1.6em auto!important}}`;
 
const LUMEN_BOOKS=[{"slug":"wizard-of-oz","id":43936,"title":"The Wonderful Wizard of Oz","author":"L. Frank Baum","genre":"Fantasy","description":"Follow Dorothy and her companions along the yellow brick road in the illustrated American fantasy classic.","tag":"ILLUSTRATED CLASSIC"},{"slug":"alice-in-wonderland","id":11,"title":"Alice’s Adventures in Wonderland","author":"Lewis Carroll","genre":"Fantasy","description":"A curious girl follows a hurried White Rabbit into a world where nothing behaves quite as it should.","tag":"FANTASY"},{"slug":"anne-of-green-gables","id":45,"title":"Anne of Green Gables","author":"L. M. Montgomery","genre":"Coming of age","description":"Anne Shirley arrives at Green Gables and brings imagination, mischief, and warmth to a quiet island community.","tag":"COMING OF AGE"},{"slug":"the-secret-garden","id":113,"title":"The Secret Garden","author":"Frances Hodgson Burnett","genre":"Children’s classic","description":"A hidden garden becomes the setting for friendship, renewal, and an unexpected transformation.","tag":"CHILDREN’S CLASSIC"},{"slug":"peter-pan","id":16,"title":"Peter Pan","author":"J. M. Barrie","genre":"Fantasy","description":"Fly beyond the nursery window to Neverland, where Wendy, Peter, and the Lost Boys face pirates and adventure.","tag":"FANTASY"},{"slug":"the-jungle-book","id":236,"title":"The Jungle Book","author":"Rudyard Kipling","genre":"Adventure","description":"Mowgli’s stories unfold beneath the laws, dangers, and strange beauty of the Indian jungle.","tag":"ADVENTURE"},{"slug":"sherlock-holmes","id":1661,"title":"The Adventures of Sherlock Holmes","author":"Arthur Conan Doyle","genre":"Mystery","description":"Twelve cases test the sharp observation and extraordinary reasoning of Sherlock Holmes.","tag":"MYSTERY"},{"slug":"pride-and-prejudice","id":1342,"title":"Pride and Prejudice","author":"Jane Austen","genre":"Romance","description":"Elizabeth Bennet and Mr. Darcy navigate first impressions, family expectations, and affection.","tag":"LITERARY CLASSIC"},{"slug":"frankenstein","id":84,"title":"Frankenstein","author":"Mary Shelley","genre":"Gothic fiction","description":"A scientist’s ambition gives life to a creation that forces him to confront responsibility and isolation.","tag":"GOTHIC"},{"slug":"treasure-island","id":120,"title":"Treasure Island","author":"Robert Louis Stevenson","genre":"Adventure","description":"A mysterious map draws Jim Hawkins into a dangerous voyage in search of buried treasure.","tag":"ADVENTURE"}] as const;
type UploadedBook={slug:string;title:string;author:string;genre:string;description:string;coverUrl?:string;visibility:string;createdAt?:string};
function BooksLibraryPage(){
 const [query,setQuery]=useState(""),[genre,setGenre]=useState(""),[sort,setSort]=useState("newest"),[uploadedBooks,setUploadedBooks]=useState<UploadedBook[]>([]);
 const [hiddenBuiltins,setHiddenBuiltins]=useState<string[]>([]);
 useEffect(()=>{fetch("/api/books/catalog-visibility").then(r=>r.ok?r.json():null).then(d=>setHiddenBuiltins(d?.hidden||[])).catch(()=>{})},[]);
 useEffect(()=>{let active=true;fetch("/api/reading-library?type=book").then(r=>r.ok?r.json():{items:[]}).then(data=>{if(active)setUploadedBooks((data.items||[]) as UploadedBook[])}).catch(()=>{});return()=>{active=false}},[]);
 const items:any[]=[...LUMEN_BOOKS.filter(book=>!hiddenBuiltins.includes(book.slug)).map(book=>({...book,creator:book.author,cover:"https://www.gutenberg.org/cache/epub/"+book.id+"/pg"+book.id+".cover.medium.jpg",isBuiltin:true})),...uploadedBooks.map(book=>({...book,creator:book.author,cover:book.coverUrl,isBuiltin:false}))];
 const genres=[...new Set(items.map(item=>item.genre).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b)));
 const term=query.trim().toLowerCase();
 const filtered=items.filter(item=>(!genre||item.genre===genre)&&(item.title+" "+item.creator+" "+item.genre+" "+(item.description||"")).toLowerCase().includes(term)).sort((a,b)=>sort==="alphabetical"?a.title.localeCompare(b.title):sort==="oldest"?Number(a.year||a.createdAt||0)-Number(b.year||b.createdAt||0):Number(b.year||b.createdAt||0)-Number(a.year||a.createdAt||0));
 return <main className="catalog-page catalog-books"><div className="catalog-heading"><div><span className="eyebrow">THE LUMEN LIBRARY</span><h1>Books</h1><p>Stories worth getting lost in. Find a classic and settle in.</p></div></div>
 <div className="catalog-tools"><label className="catalog-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search books or authors" aria-label="Search books or authors"/></label><select value={genre} onChange={e=>setGenre(e.target.value)} aria-label="Filter by genre"><option value="">All genres</option>{genres.map(g=><option key={g}>{g}</option>)}</select><select value={sort} onChange={e=>setSort(e.target.value)} aria-label="Sort books"><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="alphabetical">Alphabetical</option></select><span>{filtered.length} results</span></div>
 {filtered.length?<section className="books-catalog-grid" aria-label="Book catalog">{filtered.map(book=><article className="book-catalog-card" key={book.slug}><Link to={"/books/"+book.slug} className="book-catalog-cover">{book.cover?<img src={book.cover} alt={book.title+" cover"} loading="lazy"/>:<div className="book-uploaded-cover-art"><span>PERSONAL EDITION</span><strong>{book.title}</strong><i>{book.creator}</i></div>}<span className="book-catalog-open">More information <ArrowRight size={15}/></span></Link><div className="book-catalog-copy"><span className="eyebrow">{book.isBuiltin?book.tag:(book.visibility==="public"?"COMMUNITY EDITION":"PERSONAL COPY")}</span><h2><Link to={"/books/"+book.slug}>{book.title}</Link></h2><p>{book.creator}</p><div className="book-catalog-meta"><span>{book.genre||"Book"}</span><span>{book.isBuiltin?"Free edition":book.visibility==="public"?"Public":"Private"}</span></div><Link className="book-catalog-action" to={"/books/"+book.slug}>View details <ArrowRight size={15}/></Link></div></article>)}</section>:<EmptyState title="No books found" detail="Try another title, author, or genre."/>}
 </main>;
}

type VisualPageItem={title:string;image:string};
type VisualEdition={slug:string;title:string;creator:string;year:string;genre:string;description:string;tag:string;cover:string;pages?:VisualPageItem[];pdf?:string;readingDirection?:"rtl"|"ltr";licenseLabel?:string;source:string;sourceLabel:string};
const commonsFile=(name:string)=>"https://commons.wikimedia.org/wiki/Special:FilePath/"+encodeURIComponent(name);
const COMIC_EDITIONS:VisualEdition[]=[
 {slug:"little-nemo",title:"Little Nemo in Slumberland",creator:"Winsor McCay",year:"1906",genre:"Fantasy · Dream adventure",description:"Enter Winsor McCay’s dreamlike Sunday pages, where Nemo’s journeys bend the rules of space, scale, and imagination.",tag:"SUNDAY CLASSIC",cover:commonsFile("Little Nemo 1906-01-07.jpg"),source:"https://commons.wikimedia.org/wiki/Category:Little_Nemo_in_Slumberland,_1906",sourceLabel:"Wikimedia Commons · Public domain in the United States",pages:[
  {title:"January 7, 1906",image:commonsFile("Little Nemo 1906-01-07.jpg")},
  {title:"January 14, 1906",image:commonsFile("Little Nemo 1906-01-14.jpg")},
  {title:"January 21, 1906",image:commonsFile("Little Nemo 1906-01-21.jpg")},
  {title:"February 4, 1906",image:commonsFile("Little Nemo 1906-02-04.jpg")}
 ]},
 {slug:"dream-of-the-rarebit-fiend",title:"Dream of the Rarebit Fiend",creator:"Winsor McCay (as Silas)",year:"1904–1905",genre:"Surreal · Fantasy",description:"A landmark dream-comic series in which ordinary people find themselves trapped in wonderfully strange nightmares.",tag:"EARLY COMIC STRIP",cover:commonsFile("Dream of the Rarebit Fiend 1904-09-10.png"),source:"https://commons.wikimedia.org/wiki/Category:Dream_of_the_Rarebit_Fiend,_1904",sourceLabel:"Wikimedia Commons · Public domain in the United States",pages:[
  {title:"September 10, 1904",image:commonsFile("Dream of the Rarebit Fiend 1904-09-10.png")},
  {title:"December 10, 1904",image:commonsFile("Dream-of-the-Rarebit-Fiend-12-10-1904.jpg")},
  {title:"January 7, 1905",image:commonsFile("Dream of the Rarebit Fiend 1905-01-07.jpg")},
  {title:"January 28, 1905",image:commonsFile("Dream of the Rarebit Fiend 1905-01-28.png")}
 ]},
 {slug:"buster-brown",title:"Buster Brown",creator:"Richard F. Outcault",year:"1903",genre:"Comedy · Newspaper comics",description:"A mischievous early newspaper-comics favorite, presented here as a complete digitized year of Sunday strips.",tag:"COLLECTED EDITION",cover:commonsFile("Buster Brown.png"),source:"https://commons.wikimedia.org/wiki/File:Buster_Brown_(Newspaper_Strip)_-_Year_1903.pdf",sourceLabel:"Wikimedia Commons · Public domain scan",pdf:"https://commons.wikimedia.org/wiki/Special:Redirect/file/Buster_Brown_(Newspaper_Strip)_-_Year_1903.pdf"}
];
const MANGA_EDITIONS:VisualEdition[]=[
 {slug:"ubunchu-chapter-1",title:"Ubunchu! · Chapter 1 — Ubunchu Has Come Along",creator:"Hiroshi Seo · English adaptation by C-quel and collaborators",year:"2009",genre:"Comedy · School life · Technology",description:"The opening chapter of a lighthearted school comedy about three students discovering Ubuntu. English edition presented in its original right-to-left manga reading order.",tag:"ENGLISH · RIGHT TO LEFT",readingDirection:"rtl",licenseLabel:"CC BY-NC 3.0",cover:"https://www.animeclick.it/immagini/manga/Ubunchu/cover/Ubunchu-cover.jpg",source:"https://seotch.wordpress.com/2009/04/04/ubunchu01/",sourceLabel:"Hiroshi Seo · English RTL adaptation by C-quel · CC BY-NC 3.0",pdf:"https://pigux.com/storage/Ubunchu_RtL_Edition_rev03.pdf"},
 {slug:"ubunchu-chapter-3",title:"Ubunchu! · Chapter 3 — Time for the Forums to Debut!?",creator:"Hiroshi Seo · English translation by DoctorMO and collaborators",year:"2009",genre:"Comedy · School life · Technology",description:"The English right-to-left edition of the third chapter, including the original manga page flow.",tag:"ENGLISH · RIGHT TO LEFT",readingDirection:"rtl",licenseLabel:"CC BY-NC 3.0",cover:"https://www.animeclick.it/immagini/manga/Ubunchu/cover/Ubunchu-cover.jpg",source:"https://seotch.wordpress.com/2009/11/25/ubunchu03/",sourceLabel:"Hiroshi Seo · English RTL edition by C-quel and collaborators · CC BY-NC 3.0",pdf:"https://pigux.com/storage/ubunchu03_english_rtl_ver3.pdf"},
 {slug:"ubunchu-chapter-9",title:"Ubunchu! · Chapter 9 — Revolutionary IME Kaname",creator:"Hiroshi Seo · English translation by Tarek Saier",year:"2011",genre:"Comedy · School life · Technology",description:"A later English-translated chapter of the Ubuntu school manga, presented in right-to-left page order.",tag:"ENGLISH · RIGHT TO LEFT",readingDirection:"rtl",licenseLabel:"CC BY-NC-SA 4.0",cover:"https://www.animeclick.it/immagini/manga/Ubunchu/cover/Ubunchu-cover.jpg",source:"https://sirtetris.gitlab.io/ubunchu-translation/",sourceLabel:"Hiroshi Seo · English translation by Tarek Saier · CC BY-NC-SA 4.0",pdf:"https://sirtetris.com/assets/dl/ubunchu_09.pdf"},
 {slug:"ubunchu-chapter-10",title:"Ubunchu! · Chapter 10 — Outbreak of an Interface War!?",creator:"Hiroshi Seo · English translation by Tarek Saier",year:"2011",genre:"Comedy · School life · Technology",description:"The next chapter in the English-translated Ubuntu school manga, preserved in right-to-left page order.",tag:"ENGLISH · RIGHT TO LEFT",readingDirection:"rtl",licenseLabel:"CC BY-NC-SA 4.0",cover:"https://www.animeclick.it/immagini/manga/Ubunchu/cover/Ubunchu-cover.jpg",source:"https://sirtetris.gitlab.io/ubunchu-translation/",sourceLabel:"Hiroshi Seo · English translation by Tarek Saier · CC BY-NC-SA 4.0",pdf:"https://sirtetris.com/assets/dl/ubunchu_10.pdf"},
 {slug:"ubunchu-chapter-11",title:"Ubunchu! · Chapter 11 — My Lady Is Fond of Her Old Butler!?",creator:"Hiroshi Seo · English translation by Tarek Saier",year:"2011",genre:"Comedy · School life · Technology",description:"Another complete English chapter, set up for authentic right-to-left manga reading.",tag:"ENGLISH · RIGHT TO LEFT",readingDirection:"rtl",licenseLabel:"CC BY-NC-SA 4.0",cover:"https://www.animeclick.it/immagini/manga/Ubunchu/cover/Ubunchu-cover.jpg",source:"https://sirtetris.gitlab.io/ubunchu-translation/",sourceLabel:"Hiroshi Seo · English translation by Tarek Saier · CC BY-NC-SA 4.0",pdf:"https://sirtetris.com/assets/dl/ubunchu_11.pdf"},
 {slug:"pepper-and-carrot-book-one",title:"Pepper&Carrot · The Potion of Flight",creator:"David Revoy",year:"2014–2016",genre:"Fantasy · Adventure",description:"A full-colour, English-language fantasy manga-style webcomic about Pepper, a young witch, and her cat Carrot. A proper story with readable English dialogue, not untranslated archival scans.",tag:"ENGLISH · OPEN-LICENSED",readingDirection:"ltr",licenseLabel:"CC BY 4.0",cover:"https://www.peppercarrot.com/cache/en_B01_cover_hardcover_72pages_8.5x11_by-David-Revoy_560x250px_87q_368445.jpg",source:"https://www.peppercarrot.com/extras/print/2020-08-13b_B01_inside_72pages_8.5x11_final.pdf",sourceLabel:"David Revoy · Creative Commons Attribution 4.0",pdf:"https://www.peppercarrot.com/extras/print/2020-08-13b_B01_inside_72pages_8.5x11_final.pdf"}
];
function VisualLibraryPage({collection}:{collection:"comics"|"manga"}){
 const manga=collection==="manga",items=manga?MANGA_EDITIONS:COMIC_EDITIONS;
 const [query,setQuery]=useState(""),[genre,setGenre]=useState(""),[sort,setSort]=useState("newest"),[uploads,setUploads]=useState<any[]>([]);
 useEffect(()=>{let active=true;Promise.all([fetch("/api/reading-library?type="+(manga?"manga":"comic")),fetch("/api/library/uploads?type="+(manga?"manga":"comic"),{credentials:"same-origin"})]).then(async responses=>{const data=await Promise.all(responses.map(r=>r.ok?r.json():{items:[]}));if(active)setUploads([...new Map([...(data[0].items||[]),...(data[1].items||[])].map((item:any)=>[item.slug,item])).values()])}).catch(()=>{});return()=>{active=false}},[manga]);
 const all:any[]=[...items.map(item=>({...item,author:item.creator,isBuiltin:true})),...uploads.map(item=>({...item,creator:item.author,cover:item.coverUrl,isBuiltin:false}))];
 const genres=[...new Set(all.map(item=>item.genre).filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b)));
 const term=query.trim().toLowerCase();
 const filtered=all.filter(item=>(!genre||item.genre===genre)&&(item.title+" "+(item.creator||item.author||"")+" "+item.genre+" "+(item.description||"")).toLowerCase().includes(term)).sort((a,b)=>sort==="alphabetical"?a.title.localeCompare(b.title):sort==="oldest"?Number(String(a.year||a.createdAt||0).slice(0,4))-Number(String(b.year||b.createdAt||0).slice(0,4)):Number(String(b.year||b.createdAt||0).slice(0,4))-Number(String(a.year||a.createdAt||0).slice(0,4)));
 const base=manga?"/manga/":"/comics/";
 return <main className={"catalog-page visual-library-page "+(manga?"visual-library-manga":"visual-library-comics")}>
  <div className="catalog-heading"><div><span className="eyebrow">{manga?"THE MANGA SHELF":"THE COMIC SHELF"}</span><h1>{manga?"Manga":"Comics"}</h1><p>{manga?"Read manga and manga-inspired stories, with complete pages you can enjoy.":"Discover illustrated storytelling through classic comic strips and collected editions."}</p></div></div>
  <div className="catalog-tools"><label className="catalog-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={manga?"Search manga and creators":"Search comics and creators"} aria-label={manga?"Search manga":"Search comics"}/></label><select value={genre} onChange={e=>setGenre(e.target.value)} aria-label="Filter by genre"><option value="">All genres</option>{genres.map(g=><option key={g}>{g}</option>)}</select><select value={sort} onChange={e=>setSort(e.target.value)} aria-label="Sort editions"><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="alphabetical">Alphabetical</option></select><span>{filtered.length} results</span></div>
  {filtered.length?<section className="visual-edition-grid">{filtered.map(item=><article className={"visual-edition-card "+(!item.isBuiltin?"private-visual-edition":"")} key={item.slug}><Link to={base+item.slug} className="visual-edition-cover">{item.cover?<img src={item.cover} alt={item.title+" cover"} loading="lazy"/>:<div className="private-edition-cover"><span>PERSONAL EDITION</span><strong>{item.title}</strong><small>{item.creator||item.author}</small></div>}<span className="visual-cover-open">More information <ArrowRight size={15}/></span></Link><div className="visual-edition-copy"><span className="eyebrow">{item.isBuiltin?item.tag:(item.visibility==="public"?"COMMUNITY EDITION":"YOUR PRIVATE COPY")}</span><h2><Link to={base+item.slug}>{item.title}</Link></h2><p className="visual-edition-creator">{item.creator||item.author}{item.year&&item.isBuiltin?<> <span>·</span> {item.year}</>:null}</p><p className="visual-edition-description">{item.description||"A personal edition in your Lumen library."}</p><div className="visual-edition-meta"><span>{item.genre||"Uncategorized"}</span><span>{item.licenseLabel||(item.visibility==="public"?"Public edition":item.isBuiltin?"Archival edition":"Private copy")}</span></div><Link className="visual-edition-action" to={base+item.slug}>View details <ArrowRight size={15}/></Link></div></article>)}</section>:<EmptyState title={"No "+(manga?"manga":"comics")+" found"} detail="Try another title, creator, or genre."/>}
 </main>;
}
function ComicsLibraryPage(){return <VisualLibraryPage collection="comics"/>}
function MangaLibraryPage(){return <VisualLibraryPage collection="manga"/>}
function VisualReader({collection}:{collection:"comics"|"manga"}){
 const {slug}=useParams(),navigate=useNavigate();
 const editions=collection==="manga"?MANGA_EDITIONS:COMIC_EDITIONS;
 const edition=editions.find(item=>item.slug===slug);
 const [customEdition,setCustomEdition]=useState<any>(null),[customLoading,setCustomLoading]=useState(false);
 useEffect(()=>{let active=true;setCustomEdition(null);if(edition||!slug)return;setCustomLoading(true);fetch("/api/reading-library/"+encodeURIComponent(slug)).then(r=>r.ok?r.json():fetch("/api/library/uploads/"+encodeURIComponent(slug),{credentials:"same-origin"}).then(x=>x.ok?x.json():Promise.reject(new Error("not found")))).then(d=>{if(active)setCustomEdition(d.item)}).catch(()=>{if(active)setCustomEdition(null)}).finally(()=>{if(active)setCustomLoading(false)});return()=>{active=false}},[slug,edition?.slug]);
 const [page,setPage]=useState(0),[fit,setFit]=useState<"fit"|"width">("width");
 const touchStart=useRef<number|null>(null);
 useEffect(()=>{setPage(0);setFit("width")},[slug]);
 useEffect(()=>{const onKey=(event:KeyboardEvent)=>{if(event.target instanceof HTMLElement&&["INPUT","TEXTAREA","SELECT"].includes(event.target.tagName))return;if(event.key==="ArrowRight")setPage(value=>Math.min(value+1,(edition?.pages?.length||1)-1));if(event.key==="ArrowLeft")setPage(value=>Math.max(0,value-1))};window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey)},[edition?.slug,edition?.pages?.length]);
 if(!edition&&customLoading)return <main className="visual-reader-missing"><p>Opening your private edition…</p></main>;
 if(!edition&&customEdition)return <main className="visual-reader-page"><header className="visual-reader-header"><button type="button" className="visual-reader-back" onClick={()=>navigate(collection==="manga"?"/manga":"/comics")}><ArrowLeft size={17}/><span>Back to {collection==="manga"?"Manga":"Comics"}</span></button><div className="visual-reader-title"><strong>{customEdition.title}</strong><span>{customEdition.author} · Private edition</span></div></header><NativePdfReader title={customEdition.title} pdfUrl={customEdition.visibility==="public"?"/api/reading-library/"+encodeURIComponent(customEdition.slug)+"/file":"/api/library/uploads/"+encodeURIComponent(customEdition.slug)+"/file"} direction={collection==="manga"?"rtl":"ltr"}/></main>;
 if(!edition)return <main className="visual-reader-missing"><EmptyState title="Edition not found" detail="This edition is not in the Lumen library."/><Link to={collection==="manga"?"/manga":"/comics"}>Back to {collection}</Link></main>;
 const pageCount=edition.pages?.length||0;
 const back=()=>navigate(collection==="manga"?"/manga":"/comics");
 return <main className="visual-reader-page">
  <header className="visual-reader-header"><button type="button" className="visual-reader-back" onClick={back}><ArrowLeft size={17}/><span>Back to {collection==="manga"?"Manga":"Comics"}</span></button><div className="visual-reader-title"><strong>{edition.title}</strong><span>{edition.creator} · {edition.year}</span></div><div className="visual-reader-actions">{pageCount>0&&<><button type="button" onClick={()=>setFit(value=>value==="fit"?"width":"fit")}>{fit==="fit"?"Fit page":"Fit width"}</button><span className="visual-reader-pagecount">{page+1} / {pageCount}</span></>}</div></header>
  <section className="visual-reader-stage" onTouchStart={event=>{touchStart.current=event.touches[0]?.clientX??null}} onTouchEnd={event=>{if(touchStart.current===null)return;const delta=event.changedTouches[0].clientX-touchStart.current;if(Math.abs(delta)>55)setPage(value=>Math.max(0,Math.min(pageCount-1,value+(delta<0?1:-1))));touchStart.current=null}}>
   {edition.pdf?<NativePdfReader title={edition.title} pdfUrl={collection==="manga"?"/api/reader/"+edition.slug+".pdf":edition.pdf} direction={edition.readingDirection||(collection==="manga"?"rtl":"ltr")}/>:edition.pages?.length?<div className={"visual-reader-image-wrap fit-"+fit}><img key={edition.pages[page].image} src={edition.pages[page].image} alt={edition.title+" — "+edition.pages[page].title} onError={event=>{event.currentTarget.alt="This archival page could not be loaded. Open the source edition below.";}}/></div>:<div className="visual-reader-empty">No pages are available for this edition.</div>}
  </section>
  {pageCount>0&&<nav className="visual-reader-pagination" aria-label="Reader pages"><button type="button" disabled={page===0} onClick={()=>setPage(value=>Math.max(0,value-1))}><ChevronLeft size={17}/>Previous</button><div><span>{edition.pages?.[page]?.title}</span><strong>PAGE {String(page+1).padStart(2,"0")} <i>/</i> {String(pageCount).padStart(2,"0")}</strong></div><button type="button" disabled={page===pageCount-1} onClick={()=>setPage(value=>Math.min(pageCount-1,value+1))}>Next<ChevronRight size={17}/></button></nav>}
  <footer className="visual-reader-credit"><span>{edition.sourceLabel}</span><a href={edition.source} target="_blank" rel="noreferrer">View original source <ArrowUpRight size={13}/></a></footer>
 </main>;
}

function NativePdfReader({title,pdfUrl,direction}:{title:string;pdfUrl:string;direction:"rtl"|"ltr"}){
 const [pdf,setPdf]=useState<any>(null),[page,setPage]=useState(1),[pageCount,setPageCount]=useState(0),[loading,setLoading]=useState(true),[error,setError]=useState(""),[spread,setSpread]=useState(false),[zoom,setZoom]=useState<"fit"|"actual">("fit"),[readingDirection,setReadingDirection]=useState(direction);
 const firstCanvas=useRef<HTMLCanvasElement|null>(null),secondCanvas=useRef<HTMLCanvasElement|null>(null),stage=useRef<HTMLDivElement|null>(null);
 useEffect(()=>{setReadingDirection(direction)},[direction]);
 const progressKey="lumen-pdf-progress-"+pdfUrl;
 useEffect(()=>{try{const saved=Number(localStorage.getItem(progressKey)||1);if(saved>1)setPage(saved)}catch{}},[progressKey]);
 useEffect(()=>{if(page>0)try{localStorage.setItem(progressKey,String(page))}catch{}},[page,progressKey]);
 useEffect(()=>{let cancelled=false;setLoading(true);setError("");setPdf(null);setPageCount(0);setPage(1);const load=async()=>{
  try{
   let lib=(window as any).pdfjsLib;
   if(!lib){await new Promise<void>((resolve,reject)=>{const existing=document.querySelector('script[data-lumen-pdfjs="true"]') as HTMLScriptElement|null;if(existing){existing.addEventListener("load",()=>resolve(),{once:true});existing.addEventListener("error",()=>reject(new Error("The page rendering engine could not be reached.")),{once:true});return}const script=document.createElement("script");script.dataset.lumenPdfjs="true";script.src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";script.async=true;script.onload=()=>resolve();script.onerror=()=>reject(new Error("The page rendering engine could not be reached. Check your connection and try again."));document.head.appendChild(script)});lib=(window as any).pdfjsLib}
   if(!lib)throw new Error("The page rendering engine did not load.");
   lib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
   const response=await fetch(pdfUrl,{credentials:"same-origin",cache:"no-store"});
   if(!response.ok)throw new Error(response.status===401?"Please sign in again to open this private edition.":response.status===404?"This uploaded edition could not be found.":"The PDF could not be downloaded ("+response.status+").");
   const bytes=await response.arrayBuffer();if(bytes.byteLength<8)throw new Error("The uploaded file appears to be empty or incomplete.");
   const doc=await lib.getDocument({data:new Uint8Array(bytes),disableRange:true,disableStream:true}).promise;
   if(!cancelled){setPdf(doc);setPageCount(doc.numPages);setLoading(false)}
  }catch(e){if(!cancelled){setError(e instanceof Error?e.message:"Unable to open this edition.");setLoading(false)}}
 };void load();return()=>{cancelled=true}},[pdfUrl]);
 useEffect(()=>{if(!pdf)return;let cancelled=false;const render=async(canvas:HTMLCanvasElement|null,pageNumber:number)=>{
  if(!canvas||pageNumber>pageCount)return;
  const docPage=await pdf.getPage(pageNumber);if(cancelled)return;
  const base=docPage.getViewport({scale:1});const available=Math.max(280,(stage.current?.clientWidth||900)/(spread?2:1)-28);
  const scale=zoom==="actual"?1.35:Math.min(2.15,available/base.width*1.45);
  const viewport=docPage.getViewport({scale});const ratio=Math.min(2,window.devicePixelRatio||1);
  canvas.width=Math.floor(viewport.width*ratio);canvas.height=Math.floor(viewport.height*ratio);
  canvas.style.width=viewport.width+"px";canvas.style.height=viewport.height+"px";
  const context=canvas.getContext("2d");if(!context)return;
  await docPage.render({canvasContext:context,viewport:docPage.getViewport({scale:scale*ratio})}).promise;
 };
 void render(firstCanvas.current,page).catch(e=>{if(!cancelled)setError(e instanceof Error?e.message:"Unable to render page")});
 if(spread&&page>1&&page<pageCount)void render(secondCanvas.current,page+1).catch(e=>{if(!cancelled)setError(e instanceof Error?e.message:"Unable to render page")});
 return()=>{cancelled=true};
 },[pdf,page,pageCount,spread,zoom]);
 useEffect(()=>{if(window.innerWidth<760)setSpread(false)},[]);
 const step=spread?((page===1)?1:2):1;
 const previous=()=>setPage(value=>Math.max(1,value-(spread&&value>1?2:1)));
 const next=()=>setPage(value=>Math.min(pageCount,value+(spread&&value===1?1:step)));
 useEffect(()=>{const key=(event:KeyboardEvent)=>{if(event.key==="ArrowLeft"||event.key==="ArrowRight"){event.preventDefault();const forward=readingDirection==="rtl"?event.key==="ArrowLeft":event.key==="ArrowRight";if(forward)next();else previous()}};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key)},[page,pageCount,spread,readingDirection]);
 return <div className="native-reader">
  <div className="native-reader-toolbar"><div className="native-reader-toolbar-meta"><span className="native-reader-format">LUMEN READER</span><strong>{title}</strong></div><div className="native-reader-tools"><button type="button" onClick={()=>setReadingDirection(value=>value==="rtl"?"ltr":"rtl")} title="Change page-turn direction">{readingDirection==="rtl"?"Right to left":"Left to right"}</button><button type="button" onClick={()=>setSpread(value=>!value)} className="native-reader-spread-toggle">{spread?"Single page":"Two-page"}</button><button type="button" onClick={()=>setZoom(value=>value==="fit"?"actual":"fit")}>{zoom==="fit"?"Actual size":"Fit width"}</button></div></div>
  <div className="native-reader-stage" ref={stage}>
   {loading&&<div className="native-reader-message"><span className="native-reader-spinner"/><strong>Preparing your book</strong><p>Loading pages into the Lumen reader…</p></div>}
   {error&&<div className="native-reader-message native-reader-error"><strong>We couldn’t open this edition</strong><p>{error}</p><button type="button" onClick={()=>window.location.reload()}>Try again</button></div>}
   {!loading&&!error&&<div className={"native-reader-pages "+(spread&&page>1?"is-spread":"is-single")+" "+(readingDirection==="rtl"?"is-rtl":"is-ltr")} onTouchStart={event=>{(event.currentTarget as HTMLDivElement).dataset.touchX=String(event.touches[0]?.clientX??0)}} onTouchEnd={event=>{const start=Number((event.currentTarget as HTMLDivElement).dataset.touchX||0),delta=event.changedTouches[0].clientX-start;if(Math.abs(delta)>50){const forward=readingDirection==="rtl"?delta>0:delta<0;forward?next():previous()}}}>
    <canvas ref={firstCanvas} className="native-reader-page-canvas" aria-label={"Page "+page}/>
    {spread&&page>1&&page<pageCount&&<canvas ref={secondCanvas} className="native-reader-page-canvas" aria-label={"Page "+(page+1)}/>}
   </div>}
  </div>
  <div className="native-reader-navigation"><button type="button" onClick={previous} disabled={page<=1}><ChevronLeft size={17}/><span>Previous</span></button><div className="native-reader-progress"><strong>{page}{spread&&page>1&&page<pageCount?"–"+(page+1):""} <i>/</i> {pageCount||"—"}</strong><div><span style={{width:(pageCount?Math.min(100,page/pageCount*100):0)+"%"}}/></div></div><button type="button" onClick={next} disabled={!pageCount||page>=pageCount}><span>Next</span><ChevronRight size={17}/></button></div>
 </div>;
}

function MediaLibraryLanding({type}:{type:MediaLandingType}){
  const data=mediaLandingData[type],Icon=data.icon;
  return <main className={"media-landing media-landing-"+data.art}>
    <section className="media-landing-hero">
      <div className="media-landing-copy"><span className="eyebrow">{data.eyebrow}</span><h1>{data.title}</h1><p>{data.description}</p><div className="media-landing-status"><span className="media-landing-status-dot"/>{data.tag}</div><p className="media-landing-detail">{data.detail}</p></div>
      <div className="media-landing-art" aria-hidden="true"><div className="media-art-orbit media-art-orbit-one"/><div className="media-art-orbit media-art-orbit-two"/><div className="media-art-core"><Icon size={58} strokeWidth={1.15}/></div><span className="media-art-caption">LUMEN / {type.toUpperCase()}</span></div>
    </section>
    <section className="media-landing-features"><div className="media-landing-section-heading"><span className="eyebrow">BUILT INTO LUMEN</span><h2>A more considered experience.</h2><p>Each part of Lumen is designed to feel connected, simple, and unmistakably yours.</p></div><div className="media-landing-feature-grid">{data.features.map(([title,description],index)=><article className="media-landing-feature" key={title}><span className="media-feature-index">0{index+1}</span><h3>{title}</h3><p>{description}</p></article>)}</div></section>
    <section className="media-landing-footer"><div><span className="eyebrow">ONE PLACE FOR WHAT YOU LOVE</span><h2>Your world, all in Lumen.</h2><p>Explore the rest of your library while we prepare this experience.</p></div><Link className="primary-button" to="/">Explore Lumen <ArrowRight size={16}/></Link></section>
  </main>;
}
function NotFound(){return <main className="not-found"><span className="eyebrow">404 · LUMEN</span><h1>This scene isn’t here.</h1><p>The title or page may have moved.</p><Link className="primary-button" to="/">Return home<ArrowRight size={16}/></Link></main>}
function DiscordPage(){return <main className="product-page community-page"><span className="eyebrow">THE LUMEN COMMUNITY</span><h1>Join us on Discord.</h1><p>Connect with the Lumen community, follow updates, and join the conversation.</p><a className="primary-button" href="https://discord.gg/waA4KNWAfa" target="_blank" rel="noreferrer">Join the Lumen Discord <ArrowUpRight size={16}/></a></main>}

function ProductsPage(){return <main className="products-hub">
  <section className="products-hero"><div className="products-hero-copy"><span className="eyebrow">THE LUMEN PLATFORM</span><h1>More ways to experience Lumen.</h1><p>Purpose-built apps and tools that bring your library, your listening, and your community together—wherever you use Lumen.</p><a className="products-hero-link" href="#products">Explore the platform <ArrowRight size={16}/></a></div><div className="products-hero-art"><div className="products-orbit orbit-one"/><div className="products-orbit orbit-two"/><div className="products-app-mark"><Film size={48}/><span>LUMEN</span></div><span className="orbit-label orbit-label-top">ONE ECOSYSTEM</span><span className="orbit-label orbit-label-bottom">BUILT TOGETHER</span></div></section>
  <section className="products-intro-row" id="products"><div><span className="eyebrow">THE PRODUCT LINEUP</span><h2>One platform. Every screen.</h2></div><p>Choose the experience you need. Product availability and downloads will be published here as each release is ready.</p></section>
  <section className="products-featured"><div className="products-featured-visual"><div className="device-frame"><div className="device-screen"><div className="device-topline"><span>LUMEN MUSIC</span><span>YOUR LIBRARY</span></div><div className="device-disc"><Play size={58}/></div><div className="device-wave"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></div><strong>Your music. Everywhere.</strong><small>One library across your devices.</small></div></div><span className="visual-caption">LUMEN MUSIC EXPERIENCE</span></div><div className="products-featured-copy"><span className="product-type">01 / MUSIC APP</span><h3>Lumen Music for iOS</h3><p>Your personal music collection, ready to go. Keep your own uploads and saved tracks connected to your Lumen account, so your library travels with you.</p><ul><li><Check size={15}/> Personal library tied to your account</li><li><Check size={15}/> Access your saved music across devices</li><li><Check size={15}/> Playlists and the shared Lumen catalog</li></ul><div className="product-release-row"><span className="product-status status-planned">Planned release</span><span>iPhone and iPad</span></div><span className="download-unavailable"><ArrowRight size={15}/> Download not available yet</span></div></section>
  <section className="products-grid-section"><div className="products-section-heading"><span className="eyebrow">MORE FROM LUMEN</span><h2>Tools for the whole experience.</h2></div><div className="products-detail-grid">
    <article className="product-detail-card"><div className="product-detail-top"><span className="product-icon"><Tv size={23}/></span><span className="product-number">02</span></div><span className="product-type">DESKTOP APP</span><h3>Lumen Music for Desktop</h3><p>A dedicated desktop listening app with your account, personal library, playlists, and shared music in one place.</p><div className="product-platforms"><span>Windows</span><span>macOS</span></div><div className="product-detail-bottom"><span className="product-status status-planned">Planned</span><span className="download-unavailable">Download unavailable</span></div></article>
    <article className="product-detail-card"><div className="product-detail-top"><span className="product-icon"><Clapperboard size={23}/></span><span className="product-number">03</span></div><span className="product-type">STREAMING SERVICE</span><h3>Lumen Streaming</h3><p>The Lumen viewing experience, with your watchlist and entertainment library accessible across supported screens.</p><div className="product-platforms"><span>Web</span><span>Mobile</span><span>Desktop</span></div><div className="product-detail-bottom"><span className="product-status status-current">Available on web</span><Link to="/">Open Lumen <ArrowUpRight size={14}/></Link></div></article>
    <article className="product-detail-card"><div className="product-detail-top"><span className="product-icon"><Bookmark size={23}/></span><span className="product-number">04</span></div><span className="product-type">COMMUNITY INTEGRATION</span><h3>Lumen Discord Bot</h3><p>Bring Lumen community features into your Discord server. Bot commands, setup details, and supported features will be listed with its release.</p><div className="product-platforms"><span>Discord</span><span>Servers</span></div><div className="product-detail-bottom"><span className="product-status status-planned">Planned</span><Link to="/discord">Visit community <ArrowUpRight size={14}/></Link></div></article>
  </div></section>
  <section className="products-release-banner"><div><span className="eyebrow">STAY IN THE LOOP</span><h2>Be there when the next release lands.</h2><p>Join the Lumen Discord for product news, release announcements, and community updates.</p></div><Link className="primary-button" to="/discord">Join the Discord <ArrowUpRight size={15}/></Link></section>
</main>}

function Footer({user}:{user:User|null}){return <footer className="footer">
  <div className="footer-main">
    <div className="footer-identity">
      <Link className="footer-brand" to="/"><LumenStarMark/><span>lumen</span></Link>
      <p>Your entertainment, your music, and your community—together in one place.</p>
    </div>
    <nav className="footer-column" aria-label="Your library">
      <h3>Your library</h3><Link to="/list">My List</Link>{user&&<Link to="/group-buy">Group buys</Link>}<Link to="/wrapped">Wrapped</Link>
    </nav>
    <nav className="footer-column" aria-label="Platform">
      <h3>Platform</h3><Link to="/products">Products & downloads</Link><Link to="/discord">Discord community</Link>
    </nav>
    <nav className="footer-column" aria-label="Lumen">
      <h3>Lumen</h3><Link to="/about">About Lumen</Link><Link to="/updates">Updates</Link><Link to="/blogs">Blogs</Link>
    </nav>
    <nav className="footer-column" aria-label="Support">
      <h3>Support</h3><Link to="/contact">Contact</Link><Link to="/get-support">Help & support</Link>
    </nav>
    <nav className="footer-column" aria-label="Legal">
      <h3>Legal</h3><Link to="/legal/terms">Terms of Service</Link><Link to="/legal/privacy">Privacy Policy</Link><Link to="/legal/copyright">Copyright</Link>
    </nav>
    <nav className="footer-column" aria-label="Account">
      <h3>Account</h3>{user?<Link to="/account/overview">Account settings</Link>:<Link to="/login">Sign in</Link>}{user?<Link to="/account/security">Security</Link>:<Link to="/register">Create account</Link>}{user?.role==="admin"&&<Link to="/admin">Administration</Link>}
    </nav>
  </div>
  <div className="footer-bottom"><span>© {new Date().getFullYear()} Lumen</span><span>Made for the love of watching and listening.</span></div>
</footer>}

function AboutPage(){return <main className="company-page about-page"><span className="eyebrow">LUMEN</span><h1>About Lumen</h1></main>}

function UpdatesPage(){const entries=[
  {date:"December 16, 2026",version:"Platform update",items:["Added dedicated landing pages for Books, Comics, Audiobooks, and Podcasts.","Moved Audiobooks into Listen and added Comics to Read.","Refined account switching so multiple signed-in accounts can be kept available."]},
  {date:"December 15, 2026",version:"Music experience",items:["Introduced the redesigned music library and listening interface.","Improved the upload flow with track details for community music sharing.","Added a queue drawer and expanded now-playing experience."]},
  {date:"December 15, 2026",version:"Navigation & account",items:["Refreshed the navigation and account settings layout.","Improved responsive navigation and account access across screen sizes."]},
  {date:"December 14, 2026",version:"Lumen foundations",items:["Expanded the platform structure for a connected entertainment and community experience.","Continued work on the desktop and mobile experience."]}
];return <main className="company-page updates-page"><header className="company-page-heading"><span className="eyebrow">WHAT'S NEW</span><h1>Lumen updates</h1><p>Product changes, improvements, and new things taking shape across Lumen.</p></header><section className="changelog-list" aria-label="Lumen updates">{entries.map(entry=><article className="changelog-entry" key={entry.date+entry.version}><div className="changelog-meta"><time>{entry.date}</time><span>{entry.version}</span></div><div className="changelog-content"><h2>{entry.version}</h2><ul>{entry.items.map(item=><li key={item}>{item}</li>)}</ul></div></article>)}</section><p className="changelog-note">These updates highlight selected product changes. Smaller fixes and ongoing work may not be listed.</p></main>}

const LUMEN_BLOG_ARTICLE={slug:"a-place-for-everything-you-love",title:"A place for everything you love",category:"THE LUMEN JOURNAL",date:"December 16, 2026",readTime:"4 min read",excerpt:"Movies, music, books, and the people we share them with have always belonged together. Lumen is being built around that simple idea.",sections:[["More than a list of things to watch","The things we enjoy rarely fit into one category. A film leads us to its soundtrack. A favorite series introduces us to a new world. A book stays with us long after the last page. Music finds its way into our routines, and conversations with other people often make those experiences even better. Yet our digital lives tend to scatter these interests across separate apps and disconnected libraries."],["One connected experience","Lumen brings watching, reading, listening, and community into one evolving platform. The goal is not to make every experience feel the same. A good video player, a comfortable reading space, and a thoughtful music experience each need their own design. What connects them is the sense that they belong to one place, with a consistent identity and a library that feels like yours."],["Built around discovery and return","A library should make it easy to find something new, but just as importantly, it should help you return to what you already love. That means making room for quick saves, personal collections, reading and listening progress, and better ways to keep track of the stories and sounds you want to revisit. These pieces will grow over time, guided by how people actually use Lumen."],["A platform still taking shape","Lumen is a work in progress. New pages and features are being introduced, existing experiences are being refined, and the details matter: how a page feels on a phone, how quickly you can get back to a book, and whether the interface stays out of the way when you press play. We would rather build those foundations carefully than fill the platform with features that do not feel connected."],["Welcome to Lumen","Whether you come here for a film, a chapter, an album, or a conversation, we want Lumen to feel like a natural place to spend your time. This is the beginning of that journey."]]};
function BlogsPage(){return <main className="company-page blogs-page"><header className="company-page-heading"><span className="eyebrow">NOTES FROM LUMEN</span><h1>The Lumen blog</h1><p>Stories, ideas, and a closer look at what we're building.</p></header><section className="blog-featured-list" aria-label="Latest articles"><article className="blog-featured-card"><div className="blog-featured-art" aria-hidden="true"><span className="blog-art-mark">L</span><span className="blog-art-caption">A CONNECTED WORLD OF ENTERTAINMENT</span></div><div className="blog-featured-copy"><span className="blog-category">{LUMEN_BLOG_ARTICLE.category}</span><h2><Link to={"/blogs/"+LUMEN_BLOG_ARTICLE.slug}>{LUMEN_BLOG_ARTICLE.title}</Link></h2><p>{LUMEN_BLOG_ARTICLE.excerpt}</p><div className="blog-article-meta"><time>{LUMEN_BLOG_ARTICLE.date}</time><span>{LUMEN_BLOG_ARTICLE.readTime}</span></div><Link className="blog-read-link" to={"/blogs/"+LUMEN_BLOG_ARTICLE.slug}>Read article <ArrowRight size={15}/></Link></div></article></section></main>}
function BlogArticlePage(){const {slug}=useParams();if(slug!==LUMEN_BLOG_ARTICLE.slug)return <NotFound/>;return <main className="company-page blog-article-page"><article className="blog-article"><Link className="blog-back-link" to="/blogs"><ArrowLeft size={15}/> All articles</Link><header className="blog-article-header"><span className="blog-category">{LUMEN_BLOG_ARTICLE.category}</span><h1>{LUMEN_BLOG_ARTICLE.title}</h1><p className="blog-article-deck">{LUMEN_BLOG_ARTICLE.excerpt}</p><div className="blog-article-meta"><time>{LUMEN_BLOG_ARTICLE.date}</time><span>{LUMEN_BLOG_ARTICLE.readTime}</span></div></header><div className="blog-article-art" aria-hidden="true"><span className="blog-art-mark">L</span><span className="blog-art-caption">WATCH · READ · LISTEN · CONNECT</span></div><div className="blog-article-body">{LUMEN_BLOG_ARTICLE.sections.map(([heading,body])=><section key={heading}><h2>{heading}</h2><p>{body}</p></section>)}</div><footer className="blog-article-end"><span>THANK YOU FOR BEING HERE</span><Link to="/blogs">Back to the Lumen blog <ArrowRight size={15}/></Link></footer></article></main>}

function ContactPage(){return <main className="company-page contact-page"><header className="company-page-heading"><span className="eyebrow">GET IN TOUCH</span><h1>Contact Lumen</h1><p>Need help or want to get in touch with the Lumen team? Start with one of the channels below.</p></header><section className="contact-options"><article><span className="contact-option-label">SUPPORT</span><h2>Help with Lumen</h2><p>For account questions, technical issues, or help using the platform, visit the support page.</p><Link className="company-action" to="/get-support">Visit support <ArrowUpRight size={15}/></Link></article><article><span className="contact-option-label">COMMUNITY</span><h2>Join the conversation</h2><p>Connect with the community and follow announcements through the Lumen Discord.</p><a className="company-action" href="https://discord.gg/waA4KNWAfa" target="_blank" rel="noreferrer">Open Discord <ArrowUpRight size={15}/></a></article></section></main>}

const legalDocuments={
  terms:{label:"TERMS OF SERVICE",title:"Terms of Service",updated:"December 16, 2026",intro:"These terms describe the basic rules for accessing and using Lumen. By using the service, you agree to follow them.",sections:[
    ["Using Lumen","You must use Lumen lawfully and in a way that does not interfere with the service or other users. You are responsible for activity carried out through your account and for keeping your sign-in credentials secure."],
    ["Accounts","Provide accurate information when creating an account. Do not impersonate another person, share access in a way that compromises account security, or use the service to evade restrictions. We may restrict access when reasonably necessary to protect Lumen, its users, or the service."],
    ["Your content and uploads","You retain the rights you hold in content you submit. When you upload, publish, or otherwise make content available through Lumen, you grant Lumen the limited, non-exclusive permission needed to host, store, reproduce, process, and deliver that content so the requested features can operate. Only submit content you own or are authorized to share. You are responsible for obtaining all necessary rights and permissions."],
    ["Prohibited conduct","Do not upload or distribute content that infringes intellectual-property or privacy rights, is unlawful, contains malware, or is abusive or harmful. Do not attempt to bypass access controls, disrupt the platform, scrape it in a harmful manner, or access another user's account or data without permission."],
    ["Third-party services and availability","Some features may rely on third-party services, links, or infrastructure. Those services may have separate terms and privacy practices. Features may change, become unavailable, or be discontinued; we do not promise uninterrupted or error-free operation."],
    ["Termination and changes","You may stop using Lumen at any time. We may suspend or limit access where needed to enforce these terms, address security or legal issues, or protect users. We may update these terms as the service evolves; the updated date above indicates the latest revision."],
    ["Disclaimers and liability","Lumen is provided on an as-available basis to the extent permitted by law. Nothing in these terms excludes rights or remedies that cannot legally be excluded. To the maximum extent permitted by applicable law, Lumen is not liable for indirect, incidental, special, consequential, or punitive losses arising from use of the service."],
    ["Contact","For questions about these terms, use the Contact page or the support channels listed on Lumen."]]},
  privacy:{label:"YOUR PRIVACY",title:"Privacy Policy",updated:"December 16, 2026",intro:"This policy explains, at a high level, how information is used to operate Lumen. It should be read alongside the service's account and feature settings.",sections:[
    ["Information you provide","Lumen may process information you submit, such as account and sign-in details, profile information, messages or other content you choose to share, library activity, and metadata associated with music or other uploads."],
    ["Information generated when you use Lumen","The service necessarily processes technical information involved in requests and sessions, such as session identifiers, device or browser information made available by your browser, timestamps, and diagnostic or security events. The exact information may vary by feature and infrastructure."],
    ["How information is used","Information is used to create and secure accounts, provide requested features, store and deliver user content, maintain libraries and preferences, support community functions, troubleshoot issues, prevent abuse, and maintain the reliability and security of Lumen."],
    ["Service providers","Lumen relies on third-party infrastructure and service providers to operate parts of the platform. Those providers may process information on Lumen's behalf under their own service arrangements. The specific providers and processing locations should be confirmed and disclosed by the service operator before this policy is treated as final."],
    ["Sharing","Lumen does not make your private account information public merely because you have an account. Content you choose to publish publicly, including public music uploads or profile information you make visible, may be accessible to other users. Information may also be disclosed where required by law or necessary to protect the service and its users."],
    ["Retention and security","Information is retained for as long as reasonably necessary to provide the service, meet operational needs, resolve disputes, and comply with legal obligations. Reasonable safeguards are used, but no online service can guarantee absolute security."],
    ["Your choices and requests","You can manage certain profile and account information through account settings where those controls are available. To ask a privacy question or request access, correction, or deletion, contact Lumen through the Contact page. Some information may need to be retained for legitimate operational or legal reasons."],
    ["Children","Lumen is not intended for children who are too young to consent to online services under the laws that apply to them. If you believe a child has provided personal information improperly, contact Lumen."],
    ["Policy changes","This policy may be updated as Lumen's features, providers, and legal obligations change. The date above identifies this version."],
    ["Important publication note","Before this policy is relied on as a final legal disclosure, the Lumen operator should confirm the legal business identity and address, actual hosting and analytics providers, data-retention periods, applicable user rights, and a monitored privacy contact."]]},
  copyright:{label:"CONTENT & RIGHTS",title:"Copyright Policy",updated:"December 16, 2026",intro:"Lumen respects intellectual-property rights and expects users to share only content they own or are authorized to distribute.",sections:[
    ["Only share content you have rights to use","Do not upload, publish, stream, or distribute movies, shows, music, artwork, books, or other material unless you own the necessary rights or have permission or another lawful basis to do so. Personal use does not automatically authorize public distribution."],
    ["Report a copyright concern","If you believe content available through Lumen infringes your copyright, contact Lumen through the Contact page. Include the work you own, the specific Lumen URL or content identifier, where the original work can be reviewed, your contact details, and a statement that you have a good-faith belief the use is not authorized."],
    ["Counter-notices and disputes","If your content was removed or restricted following a copyright complaint and you believe this was a mistake, contact Lumen through the same channel with the affected content details and an explanation. Do not submit knowingly false or misleading claims."],
    ["Review and action","Lumen may review reports, restrict access to reported material, request additional information, and take action against repeat or serious infringement. A report does not guarantee removal, and Lumen may need additional information before acting."],
    ["Formal legal notices","A formal notice under a specific copyright law may require additional information and delivery to a designated agent. Lumen has not identified a registered copyright agent or formal notice address in this document. The operator must add and verify those details before representing this page as a complete statutory notice process."],
    ["Contact","Use the Lumen Contact page to submit a copyright concern. Include enough detail for the team to identify the material."]]}
};
function LegalPage({type}:{type:keyof typeof legalDocuments}){const doc=legalDocuments[type];return <main className="company-page legal-page"><header className="company-page-heading"><span className="eyebrow">{doc.label}</span><h1>{doc.title}</h1><p>Last updated {doc.updated}</p></header><article className="legal-document"><p className="legal-intro">{doc.intro}</p>{doc.sections.map(([heading,body])=><section key={heading}><h2>{heading}</h2><p>{body}</p></section>)}</article><aside className="legal-review-note"><strong>Publication status</strong><p>These are initial site documents, not legal advice or a substitute for review by a qualified attorney. Confirm Lumen's operating entity, contact details, service providers, and applicable legal requirements before treating them as final legal terms or privacy disclosures.</p></aside></main>}

function GetSupportPage(){
  return <main className="get-support-page">
    <header className="support-page-heading"><div><span className="eyebrow">LUMEN HELP CENTER</span><h1>Get Support</h1><p>Find help and get back to enjoying Lumen.</p></div></header>
    <section className="support-feature-grid" aria-label="Featured support options">
      <article className="support-feature-card support-feature-ai"><div className="support-icon-tile"><svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="7" width="14" height="12" rx="2"/><path d="M12 3v4M9 12h.01M15 12h.01M9 16h6M2 11v4M22 11v4"/></svg></div><div className="support-feature-copy"><h2>AI Assistant</h2><p>Get instant help with Lumen and your account.</p></div><span className="support-status-pill">Coming soon</span></article>
      <article className="support-feature-card support-feature-live"><div className="support-icon-tile"><svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 13v-1a9 9 0 0 1 18 0v1"/><rect x="3" y="12" width="4" height="8" rx="2"/><rect x="17" y="12" width="4" height="8" rx="2"/><path d="M17 20h-3"/></svg></div><div className="support-feature-copy"><h2>Live Chat</h2><p>Talk with a member of the Lumen support team.</p></div><span className="support-status-pill">Coming soon</span></article>
    </section>
    <section className="support-options-section"><h2 className="support-section-label">All support options</h2><div className="support-option-list">
      <article className="support-option-card"><div className="support-option-icon support-ticket-icon"><svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8a2 2 0 0 0 0 4v4h18v-4a2 2 0 0 1 0-4V4H3z"/><path d="M13 4v2m0 3v2m0 3v2"/></svg></div><div className="support-option-copy"><h3>My Tickets</h3><p>View and manage your support requests.</p></div><span className="support-option-coming">Coming soon</span><ChevronRight className="support-option-chevron" size={21}/></article>
      <article className="support-option-card"><div className="support-option-icon support-history-icon"><svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></div><div className="support-option-copy"><h3>Chat History</h3><p>Review your previous support conversations.</p></div><span className="support-option-coming">Coming soon</span><ChevronRight className="support-option-chevron" size={21}/></article>
      <article className="support-option-card"><div className="support-option-icon support-email-icon"><svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg></div><div className="support-option-copy"><h3>Email Support</h3><p>Send the team a detailed message.</p></div><span className="support-option-coming">Coming soon</span><ChevronRight className="support-option-chevron" size={21}/></article>
    </div></section>
    <section className="support-articles-section"><div className="support-articles-heading"><h2 className="support-section-label">Help articles</h2><p>Guides and answers to common questions.</p></div><div className="support-article-search" aria-disabled="true"><Search size={19}/><span>Search help articles...</span><span className="support-search-coming">Coming soon</span></div><p className="support-articles-note">Our help center articles are being prepared.</p></section>
  </main>
}