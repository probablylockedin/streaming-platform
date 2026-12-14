import { useEffect, useState } from "react";
import { ArrowUpRight, Film, Shield, UserRound, Search } from "lucide-react";
import { Link } from "react-router-dom";

type AdminMember = { id:number; name:string; displayName?:string; email:string; role:"member"|"admin"; disabled:number; createdAt:string };
type Counts = { totalUsers:number; members:number; admins:number; disabled:number; titles:number; published:number; drafts:number };

async function request<T>(url:string, init?:RequestInit):Promise<T>{
  const response=await fetch(url,{...init,headers:{"Content-Type":"application/json",...init?.headers},credentials:"same-origin"});
  if(!response.ok){const body=await response.json().catch(()=>({error:"Something went wrong."}));throw new Error(body.error??"Something went wrong.");}
  return response.status===204?undefined as T:response.json();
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
    <section className="admin-shortcuts">
      <Link to="/studio"><span className="admin-shortcut-icon"><Film size={18}/></span><span><strong>Content Studio</strong><small>Manage titles, episodes, imports, and the library.</small></span><ArrowUpRight size={16}/></Link>
      <Link to="/account/overview"><span className="admin-shortcut-icon"><UserRound size={18}/></span><span><strong>Your account</strong><small>Review your own account and security settings.</small></span><ArrowUpRight size={16}/></Link>
    </section>
  </main>;
}
