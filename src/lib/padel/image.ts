const SIZE = 160;
const QUALITY = 0.65;

/** Recorta al centro y comprime a JPEG 160×160, calidad 0.65. Devuelve data URL base64. */
export function compressSource(source: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo preparar la foto.");
  const safeW = width > 0 ? width : SIZE;
  const safeH = height > 0 ? height : SIZE;
  const scale = Math.max(SIZE / safeW, SIZE / safeH);
  const drawW = safeW * scale;
  const drawH = safeH * scale;
  ctx.fillStyle = "#102019";
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.drawImage(source, (SIZE - drawW) / 2, (SIZE - drawH) / 2, drawW, drawH);
  return canvas.toDataURL("image/jpeg", QUALITY);
}

export async function compressFile(file: Blob) {
  const bitmap = await createImageBitmap(file);
  try {
    return compressSource(bitmap, bitmap.width, bitmap.height);
  } finally {
    bitmap.close();
  }
}
