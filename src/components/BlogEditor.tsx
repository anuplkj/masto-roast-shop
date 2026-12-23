import ArticleEditor from "./ArticleEditor";
import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import type {Tables} from "@/integrations/supabase/types";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Textarea} from "@/components/ui/textarea";
import {uploadImage} from "@/lib/upload";
import {blog} from "@/lib/blog.js";

type Post=Tables<"blog_posts">;
const blank:Post={id:"",title:"",slug:"",author:"Masto Artisan Roastery",excerpt:"",body:"",cover:"",alt:"",related:"",published:false,published_at:null,updated_at:""};

export default function BlogEditor(){
 const [p,set]=useState(blank);
 const [busy,lock]=useState(false);
 const [dirty,mark]=useState(false);
 const [message,say]=useState("");
 const [preview,show]=useState(false);
 const {data,refetch,isError}=useQuery({queryKey:["admin-blog"],gcTime:0,queryFn:async()=>{
  const {data,error}=await supabase.from("blog_posts").select("*").order("updated_at",{ascending:false});
  if(error)throw error;
  return data;
 }});
 const {data:products}=useQuery({queryKey:["article-products"],queryFn:async()=>{
  const {data}=await supabase.from("products").select("slug,name").eq("active",true).eq("archived",false);
  return data;
 }});
 function edit(change:Partial<Post>){set(old=>({...old,...change}));mark(true);say("");}
 function open(post:Post){
  if(dirty&&!window.confirm("Discard unsaved edits?"))return;
  set(post);mark(false);show(false);say("");
 }
 async function save(live:boolean){
  if(p.body.length>60000)return say("Article too long to save. Shorten the text or simplify formatting.");
  if(!p.title.trim()||!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug))return say("Enter a title and a lowercase address using letters, numbers and hyphens.");
  if(live&&(!p.author.trim()||!p.excerpt.trim()||!p.body.trim()||(p.cover&&!p.alt.trim())))return say("Add an author, excerpt, article and image description for any cover.");
  if(p.published&&!live&&!window.confirm("Unpublish this article and save it as a private draft?"))return;
  lock(true);
  try{
   const {title,slug,author,excerpt,body,cover,alt,related}=p;
   const fields={title,slug,author,excerpt,body,cover,alt,related,published:live};
   const table=supabase.from("blog_posts");
   const query=p.id?table.update(fields).eq("id",p.id).eq("updated_at",p.updated_at):table.insert(fields);
   const {data:record,error}=await query.select("*").single();
   if(error||!record)throw new Error(error?.code==="PGRST116"?"Post changed elsewhere. Copy your edits and reload.":error?.message||"Save failed");
   set(record);mark(false);say(live?"Article published.":"Private draft saved.");await refetch();
  }catch(err){say(err instanceof Error?err.message:"Save failed.");}finally{lock(false);}
 }
 return <div className="grid gap-5 lg:grid-cols-[15rem_1fr]">
  <aside className="space-y-3">
   <Button disabled={busy} onClick={()=>open(blank)}>New article</Button>
   <a href="/blog" target="_blank" rel="noreferrer" className="block text-sm underline">View public blog ↗</a>
   {isError&&<Button onClick={()=>refetch()}>Retry loading</Button>}
   {data?.map(x=><button key={x.id} disabled={busy} onClick={()=>open(x)} className="block w-full break-words rounded border bg-background p-3 text-left"><span className="block text-xs uppercase">{x.published?"Published":"Draft"}</span>{x.title}</button>)}
  </aside>
  <div className="min-w-0 rounded-xl border bg-background p-5">
   <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-serif text-2xl">{p.id?"Edit article":"New article"} {dirty?"· Unsaved":""}</h2>
   <Button variant="outline" onClick={()=>show(!preview)}>{preview?"Back to editor":"Preview"}</Button></div>
   {preview?<iframe sandbox="" title="Private preview" className="h-[65vh] w-full rounded border" srcDoc={blog([p],true)}/>:
   <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm">
    <label>Title<Input maxLength={160} value={p.title} onChange={e=>edit({title:e.target.value})} onBlur={()=>{if(!p.slug&&p.title)edit({slug:p.title.toLowerCase().replace(/[^a-z0-9]+/g,"-").slice(0,120).replace(/^-|-$/g,"")});}}/></label>
    <label>Address after /blog/<Input maxLength={120} value={p.slug} onChange={e=>edit({slug:e.target.value})}/></label>
    <label>Author<Input value={p.author} onChange={e=>edit({author:e.target.value})}/></label>
    <label>Excerpt and search description<Textarea maxLength={320} value={p.excerpt} onChange={e=>edit({excerpt:e.target.value})}/></label>
    <ArticleEditor value={p.body} disabled={busy} onChange={body=>edit({body})}/>
    <label>Cover image · Uploads have public URLs even for drafts
    <Input type="file" accept="image/jpeg,image/png,image/webp" onChange={async e=>{
     const file=e.target.files?.[0];if(!file)return;
     e.target.value="";lock(true);
     try{edit({cover:await uploadImage("gallery",file,"blog")});}catch{say("Upload failed. Check your image and retry.");}finally{lock(false);}
    }}/></label>
    {p.cover&&<><img src={p.cover} alt={p.alt} className="h-32 rounded object-cover"/><Button variant="outline" onClick={()=>edit({cover:"",alt:""})}>Remove cover</Button><label>Image description<Input value={p.alt} onChange={e=>edit({alt:e.target.value})}/></label></>}
    <label>Related link<select className="block w-full rounded border bg-background p-2" value={p.related} onChange={e=>edit({related:e.target.value})}>
    <option value="">None</option><option value="/shop">Shop coffee</option><option value="/wholesale">Wholesale inquiry</option>
    {products?.map(c=><option key={c.slug} value={"/product/"+c.slug}>{c.name}</option>)}</select></label>
   </fieldset>}
   <div className="mt-5 flex flex-wrap gap-2"><Button disabled={busy} variant="outline" onClick={()=>save(false)}>{p.published?"Unpublish and save":"Save draft"}</Button>
   <Button disabled={busy} onClick={()=>save(true)}>{p.published?"Update live article":"Publish"}</Button></div>
   <p role="status" className="mt-3 text-sm">{busy?"Working…":message}</p>
  </div>
 </div>;
}
