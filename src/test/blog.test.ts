import {expect,it} from "vitest";
import {blog} from "@/lib/blog.js";
const post={slug:"test",title:"A & B",author:"Masto",excerpt:"Our test",body:"## Grind\n</script><img onerror=bad>",related:"/shop"};
it("serves readable article HTML safely",()=>{
 const html=blog([post],true);
 expect(html).toContain("<h2>Grind</h2>");
 expect(html).toContain('https://mastoportal.vercel.app/blog/test');
 expect(html).not.toContain("<img onerror");
 expect(html).toContain('"@type":"Article"');
});
it("links the blog index to published posts",()=>{
 expect(blog([post])).toContain('href="/blog/test"');
 expect(blog([])).not.toContain("/blog/test");
});
