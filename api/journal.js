import { sampleCoffees } from "../src/lib/sampleCoffees.js";
import {blog,host,esc} from "../src/lib/blog.js";
async function read(path,opts={}){
 const response=await fetch(process.env.VITE_SUPABASE_URL+"/rest/v1/"+path,{...opts,headers:{apikey:process.env.VITE_SUPABASE_PUBLISHABLE_KEY,"Content-Type":"application/json"},signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw new Error("Content unavailable");
 return response.json();
}
export default async function handler(req,res){
 res.setHeader("Cache-Control","private,no-store,max-age=0");
 const slug=req.query.slug;
 const miss=()=>res.status(404).send("Article unavailable. Visit /blog for published articles.");
 try{
  if(req.query.map==="1"){
   const [articles,products]=await Promise.all([read("blog_posts?published=eq.true&select=slug,updated_at"),read("products?active=eq.true&archived=eq.false&select=slug,updated_at")]);
   const item=(path,stamp)=>"<url><loc>"+esc(host+path)+"</loc>"+(stamp?"<lastmod>"+esc(stamp)+"</lastmod>":"")+"</url>";
   const paths=["/","/shop","/story","/wholesale","/shop-info","/blog"].map(path=>item(path));
   for(const p of articles)paths.push(item("/blog/"+encodeURIComponent(p.slug),p.updated_at));
   for(const p of products)if(!sampleCoffees.has(p.slug))paths.push(item("/product/"+encodeURIComponent(p.slug),p.updated_at));
   res.setHeader("Content-Type","application/xml; charset=utf-8");
   return res.status(200).send('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+paths.join("")+"</urlset>");
  }
  if(slug!==undefined&&(typeof slug!=="string"||!/^[a-z0-9-]{1,120}$/.test(slug)))return miss();
  const posts=await read("blog_posts?published=eq.true&"+(slug?"slug=eq."+slug+"&select=*":"select=slug,cover,alt,title,excerpt,published_at&order=published_at.desc"));
  if(slug&&!posts.length){
   const current=await read("rpc/live_article_slug",{method:"POST",body:JSON.stringify({old_slug:slug})});
   if(current&&current!==slug)return res.redirect(307,"/blog/"+encodeURIComponent(current));
   return miss();
  }
  res.setHeader("Content-Type","text/html; charset=utf-8");
  return res.status(200).send(blog(posts,!!slug));
 }catch{return res.status(503).send("Articles temporarily unavailable. Please retry shortly.");}
}
