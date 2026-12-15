/**
 * Client-side image compressor shared by gallery, admin and UMKM uploads.
 * Resizes to a maximum width of 1000px and re-encodes as JPEG at 0.8
 * quality so data-URL uploads stay well below storage/JSON limits.
 * Falls back to the original data URL when anything goes wrong.
 */

export const MAX_IMAGE_WIDTH = 1000;
export const IMAGE_JPEG_QUALITY = 0.8;
const MAX_FILE_BYTES = 15 * 1024 * 1024;

export function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("File harus berupa gambar (JPG, PNG, atau WEBP)."));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      reject(new Error("Ukuran file gambar maksimal 15 MB."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = () => {
      const raw = String(reader.result || "");
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar tidak didukung."));
      img.onload = () => {
        try {
          const scale = Math.min(1, MAX_IMAGE_WIDTH / img.width);
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(raw);
            return;
          }
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL("image/jpeg", IMAGE_JPEG_QUALITY));
        } catch {
          resolve(raw);
        }
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * onError handler for <img>: swap a broken image for the bundled fallback
 * exactly once so a bad URL can never loop.
 */
export function imageFallbackHandler(fallback: string) {
  return (e: React.SyntheticEvent<HTMLImageElement>) => {
    const el = e.currentTarget;
    if (el.src !== fallback && !el.src.endsWith(fallback)) {
      el.src = fallback;
    }
  };
}
