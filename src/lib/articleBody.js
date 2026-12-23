// Shared by the admin editor, its private preview and the public server renderer.
// Store text and permitted formatting only. Never replay arbitrary pasted HTML.
const prefix = "MASTO-RICH-1:";
export const sizes = [12, 14, 17, 20, 24, 32, 40];
const tags = new Set(["p","div","h2","h3","blockquote","ul","ol","li","b","strong","i","em","u","s","strike","br"]);
const escapeText = text => text.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const fontTag = tag => /^size[1-7]$/.test(tag);

export const bodyStyle = `
.masto-copy{font:17px/1.8 system-ui,sans-serif;color:#39261c;overflow-wrap:anywhere;white-space:pre-wrap}
.masto-copy p,.masto-copy div{margin:0 0 .85em}
.masto-copy h2,.masto-copy h3{font:normal 2rem/1.2 Georgia,serif;letter-spacing:-.025em;margin:1.1em 0 .5em}
.masto-copy h3{font-size:1.5rem}
.masto-copy blockquote{margin:1em 0;padding-left:1em;border-left:3px solid #a55235;color:#723822}
.masto-copy ul,.masto-copy ol{padding-left:1.6em;margin:.6em 0 1em;list-style:disc}
.masto-copy ol{list-style:decimal}
.masto-copy b,.masto-copy strong{font-weight:700}
.masto-copy i,.masto-copy em{font-style:italic}
.masto-copy u{text-decoration:underline}
${sizes.map((n,i)=>'.masto-copy font[size="'+(i+1)+'"]{font-size:'+n+'px}').join("\n")}`;

function render(nodes, depth=0) {
  if(!Array.isArray(nodes) || depth>60) return "";
  return nodes.map(node=>{
    if(typeof node==="string") return escapeText(node);
    if(!Array.isArray(node) || typeof node[0]!=="string") return "";
    const [tag,children]=node;
    if(tag==="br") return "<br>";
    const inside=render(children,depth+1);
    if(fontTag(tag)) return '<font size="'+tag[4]+'">'+inside+'</font>';
    if(!tags.has(tag)) return inside;
    return "<"+tag+">"+inside+"</"+tag+">";
  }).join("");
}

export function articleHtml(body) {
  if(body.startsWith(prefix)) {
    try {
      const nodes=JSON.parse(body.slice(prefix.length));
      if(Array.isArray(nodes)) return render(nodes);
    } catch { /* A legacy article may start with the same text. */ }
  }
  if(!body) return "";
  return body.split(/\r?\n+/).map(line=>line.startsWith("## ")
    ? "<h2>"+escapeText(line.slice(3))+"</h2>"
    : "<p>"+escapeText(line)+"</p>").join("");
}

export function encodeArticle(root) {
  if(!root.textContent.trim()) return "";
  function collect(parent) {
    const nodes=[];
    for(const el of parent.childNodes) {
      if(el.nodeType===3) { nodes.push(el.textContent); continue; }
      if(el.nodeType!==1) continue;
      const tag=el.localName;
      if(["script","style","iframe","object","svg","math"].includes(tag)) continue;
      let children=collect(el);
      const style=el.style;
      if(tag==="span" && style) {
        if(style.fontWeight==="bold" || Number(style.fontWeight)>=600) children=[["b",children]];
        if(style.fontStyle==="italic") children=[["i",children]];
        if((style.textDecorationLine || style.textDecoration).includes("underline")) children=[["u",children]];
        const size=sizes.indexOf(parseInt(style.fontSize,10));
        if(size>=0) children=[["size"+(size+1),children]];
      }
      const sizeTag="size"+el.getAttribute("size");
      if(tag==="font" && fontTag(sizeTag)) nodes.push([sizeTag,children]);
      else if(tags.has(tag)) nodes.push([tag,children]);
      else nodes.push(...children);
    }
    return nodes;
  }
  return prefix+JSON.stringify(collect(root));
}
