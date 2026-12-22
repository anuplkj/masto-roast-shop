import { useState } from "react";

interface Props {
  className?: string;
  label?: string;
  src?: string | null;
  alt?: string;
}

export default function ProductImage({ className = "", label, src, alt }: Props) {
  const [failed,setFailed]=useState<string>();
  if (src && failed !== src) {
    return (
      <div className={`relative overflow-hidden bg-secondary ${className}`}>
        <img onError={()=>setFailed(src)} src={src} alt={alt ?? ""} className="h-full w-full object-cover" loading="lazy" />
        {label && (
          <div className="absolute bottom-3 left-3 rounded-full bg-background/80 px-3 py-1 text-[10px] font-medium uppercase tracking-wider text-espresso backdrop-blur">
            {label}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className={`relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-beige to-secondary ${className}`}>
      <div aria-hidden="true" className="absolute inset-0 flex items-center justify-center" style={{background: ["#dbbea0","#c1c6ac","#dfb19d","#b6c5c0"][(alt||"").length%4],containerType:"inline-size"}}>
        <div className="relative grid h-[75%] w-[39%] place-items-center rounded-[3%] border-y-[5px] border-black/10 text-center text-[#793323] shadow-xl" style={{background:"linear-gradient(100deg,#c4b8a5,#f8f2e6 8%,#fffdf5 37%,#ede5d5 91%,#c4b8a5)",transform:"rotate(-5deg)"}}>
          <div className="absolute inset-x-0 top-[8%] h-[3%] border-y border-black/15" />
          <div className="w-[80%] border border-current/25 bg-[#fff8eb] px-[5%] py-[9%] leading-tight">
            <span lang="ne" style={{fontSize:"4.6cqw",fontWeight:700}}>मष्टो</span>
            <div className="font-serif" style={{fontSize:"5.2cqw",lineHeight:1}}>Masto</div>
            <div className="mx-auto my-[12%] w-1/2 border-b border-current/50"/>
            <div style={{fontSize:"2.6cqw"}}>{alt}</div>
          </div>
        </div>
      </div>
      {label && (
        <div className="absolute bottom-3 left-3 rounded-full bg-background/80 px-3 py-1 text-[10px] font-medium uppercase tracking-wider text-espresso backdrop-blur">
          {label}
        </div>
      )}
    </div>
  );
}
