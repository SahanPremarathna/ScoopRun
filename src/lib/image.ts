import { publicEnv } from "@/lib/env";

export const MENU_BUCKET = "menu-images";
const MAX_EDGE = 1200;

/** Public URL for an object in the public `menu-images` bucket. */
export function menuImageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `${publicEnv().supabaseUrl}/storage/v1/object/public/${MENU_BUCKET}/${path.split("/").map(encodeURIComponent).join("/")}`;
}

export type CompressedImage = { blob: Blob; ext: "webp" | "jpg"; width: number; height: number };

/**
 * Resizes to max 1200px on the long edge and re-encodes as WebP
 * (falls back to JPEG on browsers that can't encode WebP, e.g. older Safari).
 */
export async function compressImage(file: File): Promise<CompressedImage> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser can't process images");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const toBlob = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

  const webp = await toBlob("image/webp", 0.82);
  if (webp && webp.type === "image/webp") return { blob: webp, ext: "webp", width, height };
  const jpeg = await toBlob("image/jpeg", 0.85);
  if (!jpeg) throw new Error("Couldn't compress that image");
  return { blob: jpeg, ext: "jpg", width, height };
}
