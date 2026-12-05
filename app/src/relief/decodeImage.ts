/**
 * Turns a picked file into an object URL the rest of the pipeline can load
 * with a plain <img>.
 *
 * PNG, JPEG and WebP go straight through. TIFF does not: no browser but Safari
 * decodes it natively, so it is decoded in JS and re-encoded as a PNG blob.
 */

const TIFF_TYPES = ["image/tiff", "image/tif", "image/x-tiff"];

export function isTiff(file: File): boolean {
  if (TIFF_TYPES.includes(file.type.toLowerCase())) return true;
  // Finder and some tools hand over TIFFs with an empty or wrong MIME type,
  // so fall back to the extension.
  return /\.tiff?$/i.test(file.name);
}

export function isSupportedImage(file: File): boolean {
  return isTiff(file) || file.type.startsWith("image/");
}

async function tiffToPngUrl(file: File): Promise<string> {
  // Loaded on demand so the ~40 KB decoder is not in the first paint.
  const UTIF = (await import("utif")).default ?? (await import("utif"));
  const buf = await file.arrayBuffer();

  const ifds = UTIF.decode(buf);
  if (!ifds.length) throw new Error("This TIFF has no image inside it.");

  // Multi-page TIFFs are common from scanners; use the first page.
  const page = ifds[0];
  UTIF.decodeImage(buf, page, ifds);
  const rgba = UTIF.toRGBA8(page);

  const w = page.width;
  const h = page.height;
  if (!w || !h) throw new Error("This TIFF has no usable size.");

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D context unavailable");
  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  if (!blob) throw new Error("Could not convert this TIFF.");
  return URL.createObjectURL(blob);
}

/**
 * Returns an object URL for the file. The caller owns it and must revoke it.
 */
export async function fileToImageUrl(file: File): Promise<string> {
  if (isTiff(file)) return tiffToPngUrl(file);
  return URL.createObjectURL(file);
}
