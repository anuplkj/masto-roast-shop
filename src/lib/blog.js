import {articleHtml,bodyStyle} from "./articleBody.js";
export const host="https://mastoportal.vercel.app";
export const esc=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const photo=p=>/^https:\/\//.test(p.cover)?p.cover:host+"/masto-roastery.webp";
const image=p=>'<img src="'+esc(photo(p))+'" alt="'+esc(p.cover?p.alt:"Masto coffee at the roastery")+'">';
const date=p=>p.published_at?new Date(p.published_at).toLocaleDateString("en-GB",{timeZone:"Asia/Kathmandu",dateStyle:"long"}):"Draft";
export function blog(posts,detail=false){
 const p=detail?posts[0]:null;
 const title=(p?.title||"Coffee blog")+" | Masto Artisan Roastery";
 const url=host+"/blog"+(p?"/"+p.slug:"");
 const description=p?.excerpt||"Brewing guides, coffee origins and notes from our roastery in Hattiban, Lalitpur.";
 const data={"@context":"https://schema.org","@type":p?"Article":"Blog",url,headline:title,description,image:photo(p||{}),author:{"@type":p?.author==="Masto Artisan Roastery"?"Organization":"Person",name:p?.author||"Masto Artisan Roastery"},datePublished:p?.published_at,dateModified:p?.updated_at};
 const link=p&&/^\/(shop|wholesale|product\/[a-z0-9-]+)$/.test(p.related)?'<a class="btn" href="'+esc(p.related)+'">'+(p.related==="/wholesale"?"Request business pricing":"Explore coffee")+' →</a>':"";
 const content=p?'<article><a href="/blog">← Coffee blog</a><h1>'+esc(p.title)+'</h1><p>'+esc(p.author)+' · '+date(p)+'</p>'+image(p)+'<div class="masto-copy">'+articleHtml(p.body)+'</div>'+link+'</article>':
 '<header><div><small>HATTIBAN · LALITPUR</small><h1>Coffee blog</h1><p>'+description+'</p></div>'+image({})+'</header>'+
 (posts.length?'<section>'+posts.map(x=>'<a href="/blog/'+esc(x.slug)+'">'+image(x)+'<small>'+date(x)+'</small><h2>'+esc(x.title)+'</h2><p>'+esc(x.excerpt)+'</p><b>Read article →</b></a>').join("")+'</section>':'<h2>Our first article is brewing.</h2><a class="btn" href="/shop">Browse coffee →</a>');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><link rel="canonical" href="${esc(url)}"><meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(url)}"><meta property="og:type" content="${p?"article":"website"}"><meta property="og:image" content="${esc(data.image)}"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(data).replace(/</g,"\\u003c")}</script>
<style>
body{margin:auto;max-width:1080px;padding:0 5%;background:#fbf8f3;color:#39261c;font:17px/1.7 system-ui,sans-serif;overflow-wrap:anywhere}a{color:#802e1c;text-decoration:none}a:hover{text-decoration:underline}nav,footer{display:flex;gap:1.2rem;align-items:center;flex-wrap:wrap;font-size:14px;padding:1.2rem 0;border-bottom:1px solid #dfd6ca}nav a:first-child{font:bold 22px Georgia;margin-right:auto}footer{border-top:1px solid #dfd6ca;margin-top:4rem}h1,h2{font:normal clamp(2.4rem,6vw,4.5rem)/1.06 Georgia;letter-spacing:-.035em;margin:1rem 0}h2{font-size:2rem}img{width:100%;display:block;object-fit:cover;border-radius:12px;aspect-ratio:16/9;object-position:50% 62%;margin-bottom:1rem}header,section{display:grid;grid-template-columns:1fr 1fr;gap:2rem;align-items:start;margin:2rem 0}header{align-items:center;padding:clamp(1rem,4vw,3rem);background:#f2e6d5;border-radius:16px}header img{aspect-ratio:5/4;margin:0}small,b{font-size:.85rem;color:#85361f}section a{color:inherit}article{max-width:740px;margin:2rem auto;line-height:1.85}.btn{display:inline-block;padding:.7rem 1rem;background:#80351e;color:white;border-radius:6px;font-size:.92rem}@media(max-width:680px){header,section{grid-template-columns:1fr;gap:1rem}nav{gap:.8rem}nav a:first-child{width:100%}}
${bodyStyle}</style></head><body><nav><a href="/">मष्टो | Masto</a><a href="/shop">Shop</a><a href="/story">Story</a><a href="/blog">Blog</a><a href="/wholesale">For Business</a><a href="/cart">Cart</a></nav><main>${content}</main><footer>Masto Artisan Roastery · Hattiban, Lalitpur <a href="/shop-info">Delivery, help and privacy</a> <a href="/#contact">Contact</a></footer></body></html>`;
}
