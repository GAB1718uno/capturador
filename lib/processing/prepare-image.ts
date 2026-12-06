import sharp from "sharp";
import { ProcessedImage } from "./types";

/**
 * Prepara la imagen para su análisis con el modelo de visión:
 * - Orientación automática según metadatos EXIF (.rotate()).
 * - Limitación de tamaño para no enviar imágenes desmesuradas manteniendo alta resolución (.resize()).
 * - Ajuste de contraste suave (.linear(1.12, -8)). El grabado superficial de la piedra se pierde
 *   si se fuerza demasiado el blanco y negro, por lo que el ajuste se mantiene moderado.
 */
export async function prepareImage(
  inputBuffer: Buffer,
  _originalMimeType?: string
): Promise<ProcessedImage> {
  const processedBuffer = await sharp(inputBuffer)
    .rotate()
    .resize(2048, 2048, {
      fit: "inside",
      withoutEnlargement: true,
    })
    .linear(1.12, -8)
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();

  return {
    buffer: processedBuffer,
    mimeType: "image/jpeg",
  };
}
