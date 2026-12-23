import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bold, Italic, Underline, Strikethrough, List, ListOrdered, Quote, Undo2, Redo2, RemoveFormatting } from "lucide-react";
import { articleHtml, bodyStyle, encodeArticle, sizes } from "@/lib/articleBody.js";

const actions = [
  ["bold","Bold",Bold], ["italic","Italic",Italic], ["underline","Underline",Underline],
  ["strikeThrough","Strikethrough",Strikethrough], ["insertUnorderedList","Bulleted list",List],
  ["insertOrderedList","Numbered list",ListOrdered], ["formatBlock","Quote",Quote],
  ["removeFormat","Clear text formatting",RemoveFormatting], ["undo","Undo",Undo2], ["redo","Redo",Redo2]
] as const;

export default function ArticleEditor({value, onChange, disabled}:{
  value:string; onChange:(body:string)=>void; disabled:boolean
}) {
  const box=useRef<HTMLDivElement>(null);
  const saved=useRef<Range|null>(null);
  const last=useRef<string>();
  const [active,setActive]=useState<string[]>([]);
  const [size,setSize]=useState("");
  const [block,setBlock]=useState("p");

  // Avoid rewriting the editable DOM on keystrokes. That would lose the caret and undo history.
  useLayoutEffect(()=>{
    if(box.current && last.current!==value){
      box.current.innerHTML=articleHtml(value);
      last.current=value;
      saved.current=null;
    }
  },[value]);

  useEffect(()=>{
    function remember(){
      const selection=window.getSelection();
      if(!selection?.rangeCount || !box.current) return;
      const range=selection.getRangeAt(0);
      if(!box.current.contains(range.commonAncestorContainer)) return;
      saved.current=range.cloneRange();
      const node=selection.anchorNode;
      const element=node instanceof Element?node:node?.parentElement;
      const kind=element?.closest("h2,h3,blockquote")?.localName || "p";
      setBlock(kind);
      setSize(element?.closest("font[size]")?.getAttribute("size") || "");
      setActive(actions.filter(([cmd])=>cmd==="formatBlock"?kind==="blockquote":document.queryCommandState?.(cmd)).map(([cmd])=>cmd));
    }
    document.addEventListener("selectionchange",remember);
    return ()=>document.removeEventListener("selectionchange",remember);
  },[]);

  function sync(){
    if(!box.current)return;
    const body=encodeArticle(box.current);
    if(last.current!==body){
      last.current=body;
      onChange(body);
    }
  }

  function apply(command:string,arg=""){
    const root=box.current;
    if(!root || disabled)return;
    const selection=window.getSelection();
    const prior=saved.current;
    root.focus({preventScroll:true});
    if(selection && prior && root.contains(prior.commonAncestorContainer)){
      selection.removeAllRanges();
      selection.addRange(prior);
    }
    document.execCommand("styleWithCSS",false,"false");
    document.execCommand(command,false,arg);
    if(selection?.rangeCount) saved.current=selection.getRangeAt(0).cloneRange();
    sync();
    if(command==="fontSize")setSize(arg);
    if(command==="formatBlock")setBlock(arg);
    if(command==="removeFormat")setSize("");
    setActive(actions.filter(([cmd])=>cmd==="formatBlock"?(command==="formatBlock"?arg:block)==="blockquote":document.queryCommandState(cmd)).map(([cmd])=>cmd));
  }

  return <div className="space-y-2">
    <style>{bodyStyle}</style>
    <div className="flex items-center justify-between gap-2">
      <span id="article-label" className="font-medium">Article</span>
      <span className="text-xs text-muted-foreground">Select text to format it</span>
    </div>
    <div className="rounded-lg border bg-background focus-within:ring-1 focus-within:ring-ring">
      <div role="group" aria-label="Article formatting" className="flex flex-wrap items-center gap-1 rounded-t-lg border-b bg-muted/60 p-2">
        <select className="h-9 rounded border bg-background px-2" aria-label="Paragraph style" value={block} onChange={e=>apply("formatBlock",e.target.value)}>
          <option value="p">Paragraph</option><option value="h2">Heading</option><option value="h3">Subheading</option><option value="blockquote">Quote</option>
        </select>
        <select className="h-9 rounded border bg-background px-2" aria-label="Font size" value={size} onChange={e=>apply("fontSize",e.target.value)}>
          <option value="" disabled>Size</option>
          {sizes.map((n,i)=><option key={n} value={i+1}>{n} px</option>)}
        </select>
        {actions.map(([cmd,label,Icon])=><button type="button" key={cmd} aria-label={label} title={label}
          aria-pressed={["undo","redo","removeFormat"].includes(cmd)?undefined:active.includes(cmd)}
          onMouseDown={e=>e.preventDefault()}
          onClick={()=>apply(cmd,cmd==="formatBlock"?(block==="blockquote"?"p":"blockquote"):"")}
          className="inline-flex h-9 w-9 items-center justify-center rounded hover:bg-background aria-pressed:bg-espresso aria-pressed:text-cream">
          <Icon size={17} aria-hidden="true"/>
        </button>)}
      </div>
      <div ref={box} role="textbox" aria-labelledby="article-label" aria-multiline="true"
        contentEditable={!disabled} suppressContentEditableWarning spellCheck
        onInput={sync} onDrop={e=>e.preventDefault()}
        onPaste={e=>{e.preventDefault();document.execCommand("insertText",false,e.clipboardData.getData("text/plain"));sync();}}
        className="masto-copy min-h-72 max-h-[55vh] overflow-y-auto p-4 outline-none"/>
    </div>
    {value.length>60000 && <p role="alert" className="text-destructive">Article too long to save. Shorten the text or simplify formatting.</p>}
  </div>;
}
