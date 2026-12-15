export async function api<T>(url:string,init?:RequestInit):Promise<T>{
 const response=await fetch(url,{...init,headers:{"Content-Type":"application/json",...init?.headers},credentials:"same-origin"});
 if(!response.ok){const body=await response.json().catch(()=>({error:"Something went wrong."}));throw new Error(body.error??"Something went wrong.");}
 return response.status===204?undefined as T:response.json();
}
