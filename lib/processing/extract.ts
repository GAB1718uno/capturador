import { prepareImage } from "./prepare-image";
import { GeminiVisionProvider } from "./providers/gemini";
import { normalizeExtraction } from "./normalize";
import { GravestoneExtraction, VisionProvider } from "./types";

/**
 * Orquesta el flujo completo de extracción:
 * 1. Preparación suave de las imágenes (orientación, escalado moderado y contraste).
 * 2. Invocación del proveedor de visión (GeminiVisionProvider por defecto).
 * 3. Normalización y validación estricta de los resultados.
 */
export async function extractGravestone(
  images: { buffer: Buffer; mimeType?: string }[],
  provider?: VisionProvider
): Promise<GravestoneExtraction> {
  if (!images || images.length === 0) {
    throw new Error("Se requiere al menos una imagen para la extracción.");
  }

  // 1. Preparación de cada imagen con sharp
  const preparedImages = await Promise.all(
    images.map((img) => prepareImage(img.buffer, img.mimeType))
  );

  // 2. Invocación del proveedor (aislado por la interfaz VisionProvider)
  const visionProvider = provider ?? new GeminiVisionProvider();
  const rawExtraction = await visionProvider.extract(preparedImages);

  // 3. Normalización estricta de acuerdo a las especificaciones
  return normalizeExtraction(rawExtraction);
}
