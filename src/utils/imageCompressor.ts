export interface CompressedReceiptResult {
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
}

const MAX_DIMENSION = 1280;
const TARGET_MAX_BYTES = 200 * 1024; // 200 KB

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode receipt image'));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Pure HTML5 Canvas receipt photo compressor (100% offline, zero external packages):
 * - Resizes preserving aspect ratio so max(width, height) <= 1280px.
 * - Fills a crisp white background first so transparent PNGs never turn black.
 * - Encodes to `image/webp` at quality 0.72; verifies `blob.type` and falls back
 *   to `image/jpeg` if the browser returns `image/png` or fails WebP encoding.
 * - Steps down quality gracefully if needed so output stays under 200KB.
 */
export async function compressReceiptImage(file: File): Promise<CompressedReceiptResult> {
  const img = await loadImageFromFile(file);
  const srcW = img.naturalWidth || img.width || 1;
  const srcH = img.naturalHeight || img.height || 1;

  const scale = Math.min(1, MAX_DIMENSION / Math.max(srcW, srcH));
  let width = Math.max(1, Math.round(srcW * scale));
  let height = Math.max(1, Math.round(srcH * scale));

  const renderCanvas = (w: number, h: number): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    // Solid white background for PNG transparency safety
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas;
  };

  let canvas = renderCanvas(width, height);

  // First try WebP at 0.72; check actual blob.type (Safari/older browsers may return image/png)
  let quality = 0.72;
  let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
  let blob = await canvasToBlob(canvas, 'image/webp', quality);

  if (!blob || blob.type !== 'image/webp') {
    mimeType = 'image/jpeg';
    blob = await canvasToBlob(canvas, 'image/jpeg', quality);
  }

  if (!blob) {
    throw new Error('Failed to encode compressed receipt image');
  }

  // Step down quality if larger than 200KB target
  while (blob.size > TARGET_MAX_BYTES && quality > 0.35) {
    quality = Math.max(0.35, Number((quality - 0.12).toFixed(2)));
    const nextBlob = await canvasToBlob(canvas, mimeType, quality);
    if (nextBlob) blob = nextBlob;
    else break;
  }

  // Final dimension downscale fallback if ultra-noisy photo still exceeds 200KB
  if (blob.size > TARGET_MAX_BYTES && Math.max(width, height) > 840) {
    const downScale = 840 / Math.max(width, height);
    width = Math.max(1, Math.round(width * downScale));
    height = Math.max(1, Math.round(height * downScale));
    canvas = renderCanvas(width, height);
    const smaller = await canvasToBlob(canvas, mimeType, 0.6);
    if (smaller) blob = smaller;
  }

  return {
    blob,
    mimeType: blob.type || mimeType,
    sizeBytes: blob.size,
    width,
    height,
  };
}
