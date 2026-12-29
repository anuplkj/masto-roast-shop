import { supabase } from "@/integrations/supabase/client";

const MAX_DIM = 1600;
const QUALITY = 0.85;

async function resizeImage(file: File, preserveTransparency = false): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Could not open this image. Try a different file."));
      i.src = url;
    });
    let { width, height } = img;
    if (width > MAX_DIM || height > MAX_DIM) {
      const scale = Math.min(MAX_DIM / width, MAX_DIM / height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(img, 0, 0, width, height);

    const encode = (type: string) => new Promise<Blob | null>(resolve =>
      canvas.toBlob(resolve, type, QUALITY)
    );
    const webp = preserveTransparency ? null : await encode("image/webp");
    const blob = webp?.type === "image/webp" ? webp :
      await encode(file.type === "image/jpeg" ? "image/jpeg" : "image/png");
    if (!blob) throw new Error("Could not compress this photo.");
    if (file.type === "image/webp" && img.width <= MAX_DIM && img.height <= MAX_DIM && file.size <= blob.size) return file;
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function uploadImage(
  bucket: "product-images" | "gallery" | "branding",
  file: File,
  pathPrefix = ""
): Promise<string> {
  if(!["image/png","image/jpeg","image/webp"].includes(file.type)) throw new Error("Choose a JPEG, PNG or WebP photo.");
  const limit=bucket==="branding" && pathPrefix==="logo"?2:8;
  if(file.size>limit*1024*1024) throw new Error("Maximum image size is "+limit+" MB.");
  // Preserve transparency for branding assets (logos)
  const preserveTransparency = bucket === "branding" && file.type === "image/png";
  const blob = await resizeImage(file, preserveTransparency);
  if (blob.size > limit * 1024 * 1024) throw new Error("Compressed photo is too large. Choose a smaller image.");
  const ext =
    blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
  const path = `${pathPrefix}${pathPrefix ? "/" : ""}${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    cacheControl: "3600",
    contentType: blob.type || "image/jpeg",
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

export function pathFromPublicUrl(url: string, bucket: string): string | null {
  const marker = `/${bucket}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  return url.slice(idx + marker.length);
}

export async function deleteImage(bucket: "product-images" | "gallery" | "branding", url: string) {
  if(!url.startsWith(import.meta.env.VITE_SUPABASE_URL+"/storage/v1/object/public/")) return;
  const path = pathFromPublicUrl(url, bucket);
  if (!path) return;
  await supabase.storage.from(bucket).remove([path]);
}
