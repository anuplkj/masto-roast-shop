import {expect,it,vi} from "vitest";
import {render,screen,fireEvent,cleanup} from "@testing-library/react";
import {articleHtml,encodeArticle} from "@/lib/articleBody.js";
import {blog} from "@/lib/blog.js";
import ArticleEditor from "@/components/ArticleEditor";

function encode(html:string){
 const box=document.createElement("div");
 box.innerHTML=html;
 return encodeArticle(box);
}
it("round trips selected styles and sizes through the public renderer",()=>{
 const html='<p>Our <b><i><u><font size="5">मष्टो</font></u></i></b> coffee</p><ul><li>Grind</li></ul>';
 const body=encode(html);
 expect(articleHtml(body)).toBe(html);
 const result=blog([{title:"Test",author:"Masto",body,slug:"test"}],true);
 expect(result).toContain(html);
 expect(result).toContain('font[size="5"]{font-size:24px}');
 expect(encode(articleHtml(body))).toBe(body);
});
it("keeps legacy headings and escapes arbitrary text and markup",()=>{
 expect(articleHtml("## Story\nA & B")).toBe("<h2>Story</h2><p>A &amp; B</p>");
 expect(articleHtml(encode('<p onclick="no()">Safe<img src=x><script>bad()</script></p>'))).toBe("<p>Safe</p>");
 expect(articleHtml('MASTO-RICH-1:[["script",["<x>"]]]')).toBe("&lt;x&gt;");
 expect(encode("<p><br></p>")).toBe("");
});
it("loads old posts, captures edits and reopens styled content",()=>{
 const change=vi.fn();
 const view=render(<ArticleEditor value="## Story" onChange={change} disabled={false}/>);
 const box=screen.getByRole("textbox",{name:"Article"});
 expect(box.querySelector("h2")?.textContent).toBe("Story");
 expect(screen.getByRole("button",{name:"Underline"})).toBeTruthy();
 expect(screen.getByRole("combobox",{name:"Font size"})).toBeTruthy();
 box.innerHTML="<b>Roast</b>";
 fireEvent.input(box);
 const body=change.mock.calls[0][0];
 view.unmount();
 render(<ArticleEditor value={body} onChange={change} disabled={false}/>);
 expect(screen.getByRole("textbox").innerHTML).toBe("<b>Roast</b>");
 cleanup();
});
