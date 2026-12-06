import { NextRequest, NextResponse } from "next/server";
import { extractGravestone } from "@/lib/processing/extract";

export const runtime = "nodejs";

/**
 * Endpoint de procesamiento de imágenes de lápidas.
 * Recibe una foto principal obligatoria y opcionalmente fotos de los difuntos / detalles.
 * Devuelve los campos estructurados sin guardar todavía en la base de datos.
 */
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();

    // Foto principal obligatoria
    const primaryPhoto =
      formData.get("primaryPhoto") ||
      formData.get("photo") ||
      formData.get("primary");

    if (!primaryPhoto || !(primaryPhoto instanceof Blob)) {
      return NextResponse.json(
        { error: "Se requiere una foto principal obligatoria (primaryPhoto)." },
        { status: 400 }
      );
    }

    const primaryBuffer = Buffer.from(await primaryPhoto.arrayBuffer());
    const images: { buffer: Buffer; mimeType?: string }[] = [
      {
        buffer: primaryBuffer,
        mimeType: primaryPhoto.type || "image/jpeg",
      },
    ];

    // Fotos de difuntos o detalles opcionales
    const detailPhotos = [
      ...formData.getAll("portraitPhotos"),
      ...formData.getAll("detailPhotos"),
      ...formData.getAll("detailPhoto"),
    ];

    for (const dPhoto of detailPhotos) {
      if (dPhoto instanceof Blob && dPhoto.size > 0) {
        const detailBuffer = Buffer.from(await dPhoto.arrayBuffer());
        images.push({
          buffer: detailBuffer,
          mimeType: dPhoto.type || "image/jpeg",
        });
      }
    }

    const extraction = await extractGravestone(images);

    return NextResponse.json({
      success: true,
      extraction,
    });
  } catch (error) {
    console.error("Error al procesar la imagen de la lápida:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error interno al procesar la imagen con Gemini.",
      },
      { status: 500 }
    );
  }
}
