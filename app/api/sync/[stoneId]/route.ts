import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import fs from "fs/promises";
import { db, ensureDbInitialized } from "@/lib/db";
import { photos, records, stones } from "@/lib/db/schema";

export const runtime = "nodejs";

async function getPendingStone(stoneId: number) {
  const [stone] = await db
    .select()
    .from(stones)
    .where(and(eq(stones.id, stoneId), eq(stones.syncStatus, "pending")));
  return stone;
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ stoneId: string }> }
) {
  try {
    await ensureDbInitialized();
    const { stoneId: rawId } = await params;
    const stoneId = Number(rawId);
    if (!Number.isSafeInteger(stoneId) || stoneId <= 0) {
      return NextResponse.json({ error: "Identificador de captura no válido." }, { status: 400 });
    }

    const stone = await getPendingStone(stoneId);
    if (!stone || !stone.remoteSepulturaId || !stone.clientId) {
      return NextResponse.json({ error: "No hay una captura pendiente para sincronizar." }, { status: 404 });
    }
    const [stonePhotos, people] = await Promise.all([
      db.select().from(photos).where(eq(photos.stoneId, stoneId)).orderBy(photos.id),
      db.select().from(records).where(eq(records.stoneId, stoneId)).orderBy(records.orderIndex),
    ]);

    const photoData = await Promise.all(
      stonePhotos.map(async (photo) => ({
        id: photo.id,
        type: photo.type,
        contentType: photo.filePath.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg",
        base64: (await fs.readFile(photo.filePath)).toString("base64"),
      }))
    );
    const primaryPhoto = photoData.find((photo) => photo.type === "primary");
    if (!primaryPhoto) {
      return NextResponse.json({ error: "La foto principal de la captura no está disponible." }, { status: 500 });
    }
    const detailPhotos = photoData.filter((photo) => photo.type === "detail");
    const detailPhotoIndex = new Map(detailPhotos.map((photo, index) => [photo.id, index]));

    return NextResponse.json({
      clientId: stone.clientId,
      sepulturaId: stone.remoteSepulturaId,
      street: stone.street,
      streetNumber: stone.streetNumber,
      sharedEpitaph: stone.sharedEpitaph,
      rawInscription: stone.rawInscription,
      uncertainties: stone.uncertainties ?? [],
      people: people.map((person) => ({
        givenName: person.givenName,
        surnames: person.surnames,
        birthDate: person.birthDate,
        birthDateIso: person.birthDateIso,
        deathDate: person.deathDate,
        deathDateIso: person.deathDateIso,
        age: person.age,
        ageYears: person.ageYears,
        epitaph: person.epitaph,
        photoIndex: person.photoId == null ? null : detailPhotoIndex.get(person.photoId) ?? null,
      })),
      primaryPhoto: {
        contentType: primaryPhoto.contentType,
        base64: primaryPhoto.base64,
      },
      portraitPhotos: detailPhotos.map(({ contentType, base64 }) => ({ contentType, base64 })),
    });
  } catch (error) {
    console.error("Error al preparar una captura pendiente:", error);
    return NextResponse.json(
      { error: "No se pudo preparar la captura para sincronizar." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ stoneId: string }> }
) {
  try {
    await ensureDbInitialized();
    const { stoneId: rawId } = await params;
    const stoneId = Number(rawId);
    if (!Number.isSafeInteger(stoneId) || stoneId <= 0) {
      return NextResponse.json({ error: "Identificador de captura no válido." }, { status: 400 });
    }

    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "La confirmación de sincronización no es válida." }, { status: 400 });
    }
    const confirmation = body as Record<string, unknown>;
    const remoteCaptureId = confirmation.remoteCaptureId;
    const clientId = confirmation.clientId;
    if (
      !Number.isSafeInteger(remoteCaptureId) ||
      Number(remoteCaptureId) <= 0 ||
      typeof clientId !== "string"
    ) {
      return NextResponse.json({ error: "La confirmación de sincronización no es válida." }, { status: 400 });
    }

    const [updated] = await db
      .update(stones)
      .set({
        syncStatus: "synced",
        remoteCaptureId: Number(remoteCaptureId),
        lastSyncError: null,
      })
      .where(
        and(
          eq(stones.id, stoneId),
          eq(stones.clientId, clientId),
          eq(stones.syncStatus, "pending")
        )
      )
      .returning({ id: stones.id });
    if (!updated) {
      return NextResponse.json({ error: "La captura pendiente no coincide o ya se sincronizó." }, { status: 409 });
    }

    return NextResponse.json({ ok: true, stoneId: updated.id });
  } catch (error) {
    console.error("Error al confirmar la sincronización:", error);
    return NextResponse.json(
      { error: "No se pudo confirmar la sincronización local." },
      { status: 500 }
    );
  }
}
