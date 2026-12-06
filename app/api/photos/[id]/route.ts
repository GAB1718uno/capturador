import { NextRequest, NextResponse } from "next/server";
import { db, ensureDbInitialized } from "@/lib/db";
import { photos } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import fs from "fs/promises";
import path from "path";

export const runtime = "nodejs";

/**
 * GET /api/photos/[id]
 * Sirve la foto guardada en disco (data/photos/) asociada a la lápida.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbInitialized();

    const { id } = await params;
    const photoId = parseInt(id, 10);
    if (isNaN(photoId)) {
      return NextResponse.json({ error: "ID de foto no válido." }, { status: 400 });
    }

    const [photo] = await db
      .select()
      .from(photos)
      .where(eq(photos.id, photoId));

    if (!photo) {
      return NextResponse.json({ error: "Foto no encontrada." }, { status: 404 });
    }

    try {
      const fileBuffer = await fs.readFile(photo.filePath);
      const ext = path.extname(photo.filePath).toLowerCase();

      let contentType = "image/jpeg";
      if (ext === ".png") contentType = "image/png";
      else if (ext === ".webp") contentType = "image/webp";
      else if (ext === ".gif") contentType = "image/gif";

      return new NextResponse(fileBuffer, {
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    } catch {
      return NextResponse.json(
        { error: "Archivo de foto no encontrado en disco." },
        { status: 404 }
      );
    }
  } catch (error) {
    console.error("Error al servir la foto:", error);
    return NextResponse.json(
      { error: "Error interno al recuperar la foto." },
      { status: 500 }
    );
  }
}
