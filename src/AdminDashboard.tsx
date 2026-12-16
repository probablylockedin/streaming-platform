import { useEffect, useState } from "react";
import { ArrowUpRight, BookOpen, FileText, Film, Plus, Shield, Target, UserRound, Search, Upload, Check } from "lucide-react";
import { Link } from "react-router-dom";

type AdminMember = { id:number; name:string; displayName?:string; email:string; role:"member"|"admin"; disabled:number; createdAt:string };
type Counts = { totalUsers:number; members:number; admins:number; disabled:number; titles:number; published:number; drafts:number };

async function request<T>(url:string, init?:RequestInit):Promise<T>{
  const response=await fetch(url,{...init,headers:{"Content-Type":"application/json",...init?.headers},credentials:"same-origin"});
  if(!response.ok){const body=await response.json().catch(()=>({error:"Something went wrong."}));throw new Error(body.error??"Something went wrong.");}
  return response.status===204?undefined as T:response.json();
}

type GroupBuyAdminItem={id:number;title:string;description:string;contentTarget:string;goalCents:number;currency:string;deadline:string|null;status:string;raisedCents:number};
function AdminGroupBuys({onToast}:{onToast:(message:string)=>void}){
  const [items,setItems]=useState<GroupBuyAdminItem[]>([]);
  const [title,setTitle]=useState(""),[description,setDescription]=useState(""),[target,setTarget]=useState(""),[goal,setGoal]=useState(""),[deadline,setDeadline]=useState("");
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const load=()=>request<{groupBuys:GroupBuyAdminItem[]}>("/api/admin/group-buys").then(data=>setItems(data.groupBuys)).catch(reason=>setError(reason instanceof Error?reason.message:"Unable to load group buys"));
  useEffect(()=>{void load()},[]);
  const create=async(event:React.FormEvent)=>{event.preventDefault();setBusy(true);setError("");try{await request("/api/admin/group-buys",{method:"POST",body:JSON.stringify({title,description,contentTarget:target,goal:Number(goal),deadline})});setTitle("");setDescription("");setTarget("");setGoal("");setDeadline("");await load();onToast("Group buy created and published");}catch(reason){setError(reason instanceof Error?reason.message:"Unable to create group buy")}finally{setBusy(false)}};
  return <section className="admin-group-buys">
    <div className="admin-group-buy-heading"><div><span className="eyebrow"><Target size={13}/> COMMUNITY FUNDING</span><h2>Group buys</h2><p>Create funding campaigns for new content licenses and library additions.</p></div><span className="admin-count">{items.length} total</span></div>
    <div className="admin-group-buy-layout">
      <form className="admin-group-buy-form" onSubmit={create}>
        <div className="admin-group-buy-form-title"><Plus size={17}/><strong>Start a new group buy</strong></div>
        <label>Campaign title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={120} placeholder="e.g. Expand the anime collection" required/></label>
        <label>Content or license target<input value={target} onChange={e=>setTarget(e.target.value)} maxLength={180} placeholder="What will the funds help purchase?"/></label>
        <label>Campaign description<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={1600} rows={4} placeholder="Explain what is being funded and why…" required/></label>
        <div className="admin-group-buy-form-row"><label>Funding goal (USD)<input type="number" min="1" max="10000000" step="0.01" value={goal} onChange={e=>setGoal(e.target.value)} placeholder="250.00" required/></label><label>Target close date<input type="date" value={deadline} onChange={e=>setDeadline(e.target.value)}/></label></div>
        <p className="admin-group-buy-note">Creating a campaign publishes it to the member Group Buy page. Contributions remain disabled until secure payment checkout is connected.</p>
        {error&&<p className="admin-group-buy-error" role="alert">{error}</p>}
        <button className="primary-button" type="submit" disabled={busy}>{busy?"Creating…":"Create group buy"}<ArrowUpRight size={15}/></button>
      </form>
      <div className="admin-group-buy-list"><h3>Campaign overview</h3>{items.length===0?<p className="admin-group-buy-empty">No campaigns have been created yet.</p>:items.map(item=><article className="admin-group-buy-item" key={item.id}><div><strong>{item.title}</strong><span>{item.contentTarget||"General library funding"}</span></div><span className={item.status==="open"?"admin-status active":"admin-status disabled"}>{item.status}</span><small>{new Intl.NumberFormat("en-US",{style:"currency",currency:item.currency}).format(item.goalCents/100)} goal · {new Intl.NumberFormat("en-US",{style:"currency",currency:item.currency}).format(item.raisedCents/100)} raised</small></article>)}</div>
    </div>
  </section>;
}

type AdminBook={slug:string;title:string;author:string;genre:string;visibility:string;createdAt:string};
function AdminBookUploads({onToast}:{onToast:(message:string)=>void}){
 const [books,setBooks]=useState<AdminBook[]>([]);
 const [title,setTitle]=useState("Hunting Adeline"),[author,setAuthor]=useState("H. D. Carlton"),[genre,setGenre]=useState("Dark Romance"),[description,setDescription]=useState("Book 2 of the Cat & Mouse Duet.");
 const [pdf,setPdf]=useState<File|null>(null),[cover,setCover]=useState<File|null>(null),[rightsConfirmed,setRightsConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const load=()=>request<{books:AdminBook[]}>("/api/admin/books").then(data=>setBooks(data.books)).catch(reason=>setError(reason instanceof Error?reason.message:"Unable to load your books."));
 useEffect(()=>{void load()},[]);
 const upload=async(event:React.FormEvent)=>{
  event.preventDefault();setError("");
  if(!pdf){setError("Choose the book PDF first.");return}
  if(!rightsConfirmed){setError("Confirm that you own this copy or have permission to store it privately.");return}
  setBusy(true);
  try{
   const response=await fetch("/api/admin/books",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/pdf","X-Book-Title":encodeURIComponent(title),"X-Book-Author":encodeURIComponent(author),"X-Book-Genre":encodeURIComponent(genre),"X-Book-Description":encodeURIComponent(description),"X-Book-Rights-Confirmed":"true"},body:pdf});
   const data=await response.json().catch(()=>({error:"Unable to upload this book."}));
   if(!response.ok)throw new Error(data.error||"Unable to upload this book.");
   if(cover){
    const coverResponse=await fetch("/api/admin/books/"+encodeURIComponent(data.book.slug)+"/cover",{method:"POST",credentials:"same-origin",headers:{"Content-Type":cover.type},body:cover});
    if(!coverResponse.ok){const coverError=await coverResponse.json().catch(()=>({error:"The book was added, but its cover could not be saved."}));throw new Error(coverError.error||"The book was added, but its cover could not be saved.")}
   }
   setPdf(null);setCover(null);setRightsConfirmed(false);const pdfInput=document.getElementById("admin-book-pdf") as HTMLInputElement|null;if(pdfInput)pdfInput.value="";const coverInput=document.getElementById("admin-book-cover") as HTMLInputElement|null;if(coverInput)coverInput.value="";
   await load();onToast(title+" added to your personal Books library.");
  }catch(reason){setError(reason instanceof Error?reason.message:"Unable to upload this book.")}finally{setBusy(false)}
 };
 return <section className="admin-book-library">
  <div className="admin-book-heading"><div><span className="eyebrow"><BookOpen size={13}/> PERSONAL LIBRARY</span><h2>Book uploads</h2><p>Add PDF books to your private Lumen library. Uploaded books are only visible to the account that added them.</p></div><span className="admin-count">{books.length} {books.length===1?"book":"books"}</span></div>
  <div className="admin-book-layout">
   <form className="admin-book-form" onSubmit={upload}>
    <div className="admin-book-form-title"><Upload size={17}/><strong>Add a book</strong></div>
    <div className="admin-book-fields"><label>Book title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={140} required/></label><label>Author<input value={author} onChange={e=>setAuthor(e.target.value)} maxLength={120} required/></label><label>Genre<input value={genre} onChange={e=>setGenre(e.target.value)} maxLength={60} placeholder="Fantasy, romance, mystery…"/></label><label>Description<textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={1200} rows={3} placeholder="A short description of the book."/></label></div>
    <label className="admin-book-file"><FileText size={17}/><span><strong>{pdf?pdf.name:"Choose a PDF book"}</strong><small>{pdf?(pdf.size/1024/1024).toFixed(1)+" MB · PDF selected":"PDF format · up to 60 MB"}</small></span><input id="admin-book-pdf" type="file" accept="application/pdf,.pdf" onChange={e=>setPdf(e.target.files?.[0]??null)} required/></label>
    <label className="admin-book-file admin-book-cover-file"><span><strong>{cover?cover.name:"Add a cover image (optional)"}</strong><small>JPG, PNG, or WebP · up to 8 MB</small></span><input id="admin-book-cover" type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setCover(e.target.files?.[0]??null)}/></label>
    <label className="admin-book-rights"><input type="checkbox" checked={rightsConfirmed} onChange={e=>setRightsConfirmed(e.target.checked)}/><span>I own this copy or have permission to store it in my private Lumen library.</span></label>
    {error&&<p className="admin-book-error" role="alert">{error}</p>}
    <button className="primary-button admin-book-submit" type="submit" disabled={busy||!pdf}>{busy?"Uploading book…":"Add to Books"}<Upload size={15}/></button>
    <p className="admin-book-private-note"><Shield size={13}/> Private by default. Files are stored in Lumen’s private file storage, not in the public site repository.</p>
   </form>
   <div className="admin-book-list"><h3>Your uploaded books</h3>{books.length?books.map(book=><article className="admin-book-item" key={book.slug}><span className="admin-book-item-icon"><BookOpen size={17}/></span><div><strong>{book.title}</strong><small>{book.author} · {book.genre||"Book"}</small></div><span className="admin-book-private">PRIVATE</span></article>):<div className="admin-book-empty">Your personal uploads will appear here.</div>}</div>
  </div>
 </section>;
}

export default function AdminDashboard({currentUserId,onToast}:{currentUserId:number;onToast:(message:string)=>void}){
  const [counts,setCounts]=useState<Counts>({totalUsers:0,members:0,admins:0,disabled:0,titles:0,published:0,drafts:0});
  const [members,setMembers]=useState<AdminMember[]>([]);
  const [search,setSearch]=useState("");
  const [loading,setLoading]=useState(true);
  const [busyId,setBusyId]=useState<number|null>(null);
  const [error,setError]=useState("");

  const loadSummary=async()=>{
    const result=await request<{counts:Counts}>("/api/admin/summary");
    setCounts(result.counts);
  };
  useEffect(()=>{let active=true;setLoading(true);setError("");
    Promise.all([request<{members:AdminMember[]}>(`/api/admin/members?q=${encodeURIComponent(search)}`),request<{counts:Counts}>("/api/admin/summary")])
      .then(([people,summary])=>{if(active){setMembers(people.members);setCounts(summary.counts)}})
      .catch(reason=>{if(active)setError(reason instanceof Error?reason.message:"Unable to load the admin dashboard")})
      .finally(()=>{if(active)setLoading(false)});
    return()=>{active=false};
  },[search]);

  const toggleDisabled=async(member:AdminMember)=>{
    setBusyId(member.id);
    try{
      await request(`/api/admin/members/${member.id}`,{method:"PATCH",body:JSON.stringify({disabled:!member.disabled})});
      await Promise.all([loadSummary(),request<{members:AdminMember[]}>(`/api/admin/members?q=${encodeURIComponent(search)}`).then(data=>setMembers(data.members))]);
      onToast(member.disabled?"Account re-enabled":"Account disabled");
    }catch(reason){onToast(reason instanceof Error?reason.message:"Unable to update account")}
    finally{setBusyId(null)}
  };

  return <main className="admin-page">
    <div className="admin-heading">
      <div><span className="eyebrow"><Shield size={13}/> LUMEN ADMINISTRATION</span><h1>Platform overview</h1><p>Monitor Lumen, review member accounts, and manage platform access.</p></div>
      <Link className="admin-studio-link" to="/studio">Open Lumen Studio <ArrowUpRight size={15}/></Link>
    </div>
    <section className="admin-stat-grid" aria-label="Platform statistics">
      <article className="admin-stat"><span><UserRound size={16}/> Total accounts</span><strong>{Number(counts.totalUsers||0).toLocaleString()}</strong><small>All registered accounts</small></article>
      <article className="admin-stat"><span><UserRound size={16}/> Active members</span><strong>{Number(counts.members||0).toLocaleString()}</strong><small>Standard member accounts</small></article>
      <article className="admin-stat"><span><Shield size={16}/> Administrators</span><strong>{Number(counts.admins||0).toLocaleString()}</strong><small>Accounts with admin access</small></article>
      <article className="admin-stat"><span><Film size={16}/> Library titles</span><strong>{Number(counts.titles||0).toLocaleString()}</strong><small>{counts.published} published · {counts.drafts} drafts</small></article>
    </section>
    <section className="admin-panel">
      <div className="admin-panel-heading"><div><span className="eyebrow">ACCOUNT DIRECTORY</span><h2>Members and administrators</h2><p>Review account status and access. Administrator accounts are protected from member-level actions.</p></div><span className="admin-count">{counts.disabled} disabled</span></div>
      <label className="admin-search"><Search size={16}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search by name or email" aria-label="Search accounts"/></label>
      {error?<div className="admin-empty" role="alert">{error}</div>:loading?<div className="admin-empty">Loading account directory…</div>:members.length===0?<div className="admin-empty">No accounts match this search.</div>:
      <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Account</th><th>Email</th><th>Role</th><th>Joined</th><th>Status</th><th>Access</th></tr></thead><tbody>
        {members.map(member=><tr key={member.id}><td><strong>{member.displayName||member.name}</strong></td><td>{member.email}</td><td><span className={member.role==="admin"?"admin-role":"member-role"}>{member.role==="admin"?"Administrator":"Member"}</span></td><td>{member.createdAt?new Date(member.createdAt).toLocaleDateString():"—"}</td><td><span className={member.disabled?"admin-status disabled":"admin-status active"}>{member.disabled?"Disabled":"Active"}</span></td><td>{member.role==="admin"||member.id===currentUserId?<span className="admin-protected">Protected</span>:<button className="admin-access-button" disabled={busyId===member.id} onClick={()=>void toggleDisabled(member)}>{busyId===member.id?"Saving…":member.disabled?"Re-enable":"Disable"}</button>}</td></tr>)}
      </tbody></table></div>}
      <div className="admin-panel-footer"><span>Account access changes take effect immediately.</span><button type="button" onClick={()=>{setSearch("");setError("");}}><ArrowUpRight size={13}/> Reset search</button></div>
    </section>
    <AdminBookUploads onToast={onToast}/>
    <AdminGroupBuys onToast={onToast}/>
    <section className="admin-shortcuts">
      <Link to="/studio"><span className="admin-shortcut-icon"><Film size={18}/></span><span><strong>Content Studio</strong><small>Manage titles, episodes, imports, and the library.</small></span><ArrowUpRight size={16}/></Link>
      <Link to="/account/overview"><span className="admin-shortcut-icon"><UserRound size={18}/></span><span><strong>Your account</strong><small>Review your own account and security settings.</small></span><ArrowUpRight size={16}/></Link>
    </section>
  </main>;
}
