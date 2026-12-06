import { NextRequest, NextResponse } from "next/server";
import { db, ensureDbInitialized } from "@/lib/db";
import { stones, records, photos } from "@/lib/db/schema";
import { eq, and, ne } from "drizzle-orm";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

export const runtime = "nodejs";

/**
 * GET /api/records/[id]
 * Enseña la ficha individual con la ubicación de la sepultura (calle y número de la piedra)
 * y el nombre y apellidos; nacimiento, fallecimiento, edad y epitafio solo si tienen valor,
 * más la foto del fallecido (si la tiene), las fotos de la piedra y las otras personas de la misma sepultura.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbInitialized();

    const { id } = await params;
    const recordId = parseInt(id, 10);
    if (isNaN(recordId)) {
      return NextResponse.json({ error: "ID de ficha no válido." }, { status: 400 });
    }

    const [record] = await db
      .select()
      .from(records)
      .where(eq(records.id, recordId));

    if (!record) {
      return NextResponse.json({ error: "Ficha no encontrada." }, { status: 404 });
    }

    // Obtener la lápida asociada
    const [stone] = await db
      .select()
      .from(stones)
      .where(eq(stones.id, record.stoneId));

    // Obtener las fotos de la piedra
    const stonePhotos = await db
      .select()
      .from(photos)
      .where(eq(photos.stoneId, record.stoneId))
      .orderBy(photos.id);

    // Obtener las otras personas que comparten la misma piedra
    const otherPeople = await db
      .select({
        id: records.id,
        orderIndex: records.orderIndex,
        photoId: records.photoId,
        givenName: records.givenName,
        surnames: records.surnames,
        birthDate: records.birthDate,
        deathDate: records.deathDate,
        age: records.age,
        ageYears: records.ageYears,
      })
      .from(records)
      .where(and(eq(records.stoneId, record.stoneId), ne(records.id, record.id)))
      .orderBy(records.orderIndex);

    // Identificar la foto del fallecido si está vinculada
    const portraitPhoto = record.photoId
      ? stonePhotos.find((p) => p.id === record.photoId)
      : undefined;

    return NextResponse.json({
      record: {
        id: record.id,
        stoneId: record.stoneId,
        photoId: record.photoId,
        portraitUrl: portraitPhoto ? `/api/photos/${portraitPhoto.id}` : null,
        orderIndex: record.orderIndex,
        givenName: record.givenName,
        surnames: record.surnames,
        birthDate: record.birthDate,
        birthDateIso: record.birthDateIso,
        deathDate: record.deathDate,
        deathDateIso: record.deathDateIso,
        age: record.age,
        ageYears: record.ageYears,
        epitaph: record.epitaph,
        createdAt: record.createdAt,
      },
      stone: stone
        ? {
            id: stone.id,
            street: stone.street,
            streetNumber: stone.streetNumber,
            sharedEpitaph: stone.sharedEpitaph,
            rawInscription: stone.rawInscription,
            uncertainties: stone.uncertainties,
            createdAt: stone.createdAt,
          }
        : null,
      photos: stonePhotos.map((p) => ({
        id: p.id,
        type: p.type,
        url: `/api/photos/${p.id}`,
      })),
      otherPeople: otherPeople.map((p) => ({
        ...p,
        portraitUrl: p.photoId ? `/api/photos/${p.photoId}` : null,
      })),
    });
  } catch (error) {
    console.error("Error al obtener la ficha:", error);
    return NextResponse.json(
      { error: "Error interno al recuperar la ficha." },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/records/[id]
 * Actualiza una ficha existente, los datos compartidos de su lápida y sus fotos opcionales.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await ensureDbInitialized();

    const { id } = await params;
    const recordId = Number.parseInt(id, 10);
    if (!Number.isInteger(recordId) || recordId <= 0) {
      return NextResponse.json({ error: "ID de ficha no válido." }, { status: 400 });
    }

    const [existingRecord] = await db
      .select()
      .from(records)
      .where(eq(records.id, recordId));
    if (!existingRecord) {
      return NextResponse.json({ error: "Ficha no encontrada." }, { status: 404 });
    }

    const [existingStone] = await db
      .select()
      .from(stones)
      .where(eq(stones.id, existingRecord.stoneId));
    if (!existingStone) {
      return NextResponse.json({ error: "No se encontró la lápida asociada." }, { status: 404 });
    }

    const formData = await req.formData();
    const recordRaw = formData.get("record");
    const stoneRaw = formData.get("stone");
    if (typeof recordRaw !== "string" || typeof stoneRaw !== "string") {
      return NextResponse.json({ error: "Faltan los datos de la ficha o de la lápida." }, { status: 400 });
    }

    let recordInput: unknown;
    let stoneInput: unknown;
    try {
      recordInput = JSON.parse(recordRaw);
      stoneInput = JSON.parse(stoneRaw);
    } catch {
      return NextResponse.json({ error: "Los datos enviados no tienen un formato válido." }, { status: 400 });
    }
    if (
      !recordInput ||
      typeof recordInput !== "object" ||
      Array.isArray(recordInput) ||
      !stoneInput ||
      typeof stoneInput !== "object" ||
      Array.isArray(stoneInput)
    ) {
      return NextResponse.json({ error: "Los datos enviados no tienen un formato válido." }, { status: 400 });
    }

    const recordData = recordInput as Record<string, unknown>;
    const stoneData = stoneInput as Record<string, unknown>;

    const recordTextFields = [
      "givenName",
      "surnames",
      "birthDate",
      "birthDateIso",
      "deathDate",
      "deathDateIso",
      "age",
      "epitaph",
    ] as const;
    if (
      !recordTextFields.every(
        (field) => recordData[field] === null || typeof recordData[field] === "string"
      )
    ) {
      return NextResponse.json({ error: "Hay campos de la ficha con un formato no válido." }, { status: 400 });
    }

    const hasName =
      (typeof recordData.givenName === "string" && recordData.givenName.trim().length > 0) ||
      (typeof recordData.surnames === "string" && recordData.surnames.trim().length > 0);
    if (!hasName) {
      return NextResponse.json(
        { error: "La ficha debe tener al menos nombre o apellidos." },
        { status: 400 }
      );
    }

    const ageYears = recordData.ageYears;
    if (ageYears !== null && (!Number.isInteger(ageYears) || Number(ageYears) < 0)) {
      return NextResponse.json({ error: "La edad en años debe ser un entero válido." }, { status: 400 });
    }

    const stoneTextFields = [
      "street",
      "streetNumber",
      "sharedEpitaph",
      "rawInscription",
    ] as const;
    if (
      !stoneTextFields.every(
        (field) => stoneData[field] === null || typeof stoneData[field] === "string"
      ) ||
      !Array.isArray(stoneData.uncertainties) ||
      !stoneData.uncertainties.every((item) => typeof item === "string")
    ) {
      return NextResponse.json({ error: "Hay campos de la lápida con un formato no válido." }, { status: 400 });
    }

    const portraitEntry = formData.get("portraitPhoto");
    const primaryEntry = formData.get("primaryPhoto");
    const portraitFile =
      portraitEntry instanceof Blob && portraitEntry.size > 0 ? portraitEntry : null;
    const primaryFile =
      primaryEntry instanceof Blob && primaryEntry.size > 0 ? primaryEntry : null;
    const removePortrait = formData.get("removePortrait") === "true";

    for (const file of [portraitFile, primaryFile]) {
      if (file && !["image/jpeg", "image/png"].includes(file.type)) {
        return NextResponse.json(
          { error: "Las fotos deben estar en formato JPEG o PNG." },
          { status: 400 }
        );
      }
    }

    const savePhotoFile = async (file: Blob, type: "primary" | "detail") => {
      const extension = file.type === "image/png" ? "png" : "jpg";
      const filename = `stone-${existingStone.id}-${type}-edit-${crypto.randomBytes(8).toString("hex")}.${extension}`;
      const filePath = path.resolve(process.cwd(), "data", "photos", filename);
      await fs.writeFile(filePath, Buffer.from(await file.arrayBuffer()));
      const [photo] = await db
        .insert(photos)
        .values({
          stoneId: existingStone.id,
          type,
          filePath,
        })
        .returning();
      return photo.id;
    };

    const newPrimaryPhotoId = primaryFile
      ? await savePhotoFile(primaryFile, "primary")
      : null;
    const newPortraitPhotoId = portraitFile
      ? await savePhotoFile(portraitFile, "detail")
      : null;

    await db
      .update(stones)
      .set({
        street: typeof stoneData.street === "string" ? stoneData.street.trim() || null : null,
        streetNumber:
          typeof stoneData.streetNumber === "string"
            ? stoneData.streetNumber.trim() || null
            : null,
        sharedEpitaph:
          typeof stoneData.sharedEpitaph === "string"
            ? stoneData.sharedEpitaph.trim() || null
            : null,
        rawInscription:
          typeof stoneData.rawInscription === "string"
            ? stoneData.rawInscription.trim() || null
            : null,
        uncertainties: (stoneData.uncertainties as string[])
          .map((item) => item.trim())
          .filter(Boolean),
      })
      .where(eq(stones.id, existingStone.id));

    await db
      .update(records)
      .set({
        givenName:
          typeof recordData.givenName === "string"
            ? recordData.givenName.trim() || null
            : null,
        surnames:
          typeof recordData.surnames === "string"
            ? recordData.surnames.trim() || null
            : null,
        birthDate:
          typeof recordData.birthDate === "string"
            ? recordData.birthDate.trim() || null
            : null,
        birthDateIso:
          typeof recordData.birthDateIso === "string"
            ? recordData.birthDateIso.trim() || null
            : null,
        deathDate:
          typeof recordData.deathDate === "string"
            ? recordData.deathDate.trim() || null
            : null,
        deathDateIso:
          typeof recordData.deathDateIso === "string"
            ? recordData.deathDateIso.trim() || null
            : null,
        age: typeof recordData.age === "string" ? recordData.age.trim() || null : null,
        ageYears: ageYears === null ? null : Number(ageYears),
        epitaph:
          typeof recordData.epitaph === "string"
            ? recordData.epitaph.trim() || null
            : null,
        photoId:
          newPortraitPhotoId ??
          (removePortrait ? null : existingRecord.photoId),
      })
      .where(eq(records.id, recordId));

    return NextResponse.json({
      success: true,
      recordId,
      primaryPhotoId: newPrimaryPhotoId,
      portraitPhotoId: newPortraitPhotoId,
    });
  } catch (error) {
    console.error("Error al actualizar la ficha:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error interno al actualizar la ficha.",
      },
      { status: 500 }
    );
  }
}
