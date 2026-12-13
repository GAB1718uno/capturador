import { NextRequest, NextResponse } from "next/server";
import { db, ensureDbInitialized } from "@/lib/db";
import { stones, records, photos } from "@/lib/db/schema";
import { PersonExtraction } from "@/lib/processing/types";
import { inArray } from "drizzle-orm";
import { eq } from "drizzle-orm";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

export const runtime = "nodejs";

export type PersonWithPhotoAssignment = PersonExtraction & {
  photoIndex?: number | null;
};

/**
 * GET /api/records
 * Devuelve la lista de fallecidos: una fila por persona con apellidos, nombre, sepultura,
 * edad (si existe), enlace a las otras personas que comparten la lápida y foto del fallecido si la tiene.
 */
export async function GET() {
  try {
    await ensureDbInitialized();

    const allRecords = await db.select().from(records);
    if (allRecords.length === 0) {
      return NextResponse.json([]);
    }

    // Obtener las piedras correspondientes
    const stoneIds = Array.from(new Set(allRecords.map((r) => r.stoneId)));
    const allStones = await db
      .select()
      .from(stones)
      .where(inArray(stones.id, stoneIds));

    const stoneMap = new Map<number, (typeof allStones)[0]>();
    for (const s of allStones) {
      stoneMap.set(s.id, s);
    }

    // Agrupar registros por piedra para saber si comparte lápida con otros
    const stoneRecordsMap = new Map<number, number[]>();
    for (const r of allRecords) {
      const list = stoneRecordsMap.get(r.stoneId) || [];
      list.push(r.id);
      stoneRecordsMap.set(r.stoneId, list);
    }

    // Mapear cada fallecido según las especificaciones
    const result = allRecords.map((r) => {
      const stone = stoneMap.get(r.stoneId);
      const allOnStone = stoneRecordsMap.get(r.stoneId) || [];
      const otherRecordIds = allOnStone.filter((id) => id !== r.id);

      return {
        id: r.id,
        stoneId: r.stoneId,
        orderIndex: r.orderIndex,
        photoId: r.photoId,
        portraitUrl: r.photoId ? `/api/photos/${r.photoId}` : null,
        givenName: r.givenName,
        surnames: r.surnames,
        street: stone?.street ?? null,
        streetNumber: stone?.streetNumber ?? null,
        birthDate: r.birthDate,
        birthDateIso: r.birthDateIso,
        deathDate: r.deathDate,
        deathDateIso: r.deathDateIso,
        age: r.age,
        ageYears: r.ageYears,
        sharedRecordCount: allOnStone.length,
        otherRecordIds,
        createdAt: r.createdAt,
      };
    });

    // Ordenar cronológicamente descendente
    result.sort((a, b) => b.id - a.id);

    return NextResponse.json(result);
  } catch (error) {
    console.error("Error al listar las fichas:", error);
    return NextResponse.json(
      { error: "Error interno al listar las fichas." },
      { status: 500 }
    );
  }
}

/**
 * POST /api/records
 * Recibe la revisión completa (varias personas), calle y número (propios de la piedra)
 * y las fotos (foto general de la lápida y N fotos de difuntos).
 * Guarda la lápida (stones), las N fichas (records) y vincula a cada fallecido su foto correspondiente.
 */
export async function POST(req: NextRequest) {
  try {
    await ensureDbInitialized();

    const contentType = req.headers.get("content-type") || "";
    let street: string | null = null;
    let streetNumber: string | null = null;
    let sharedEpitaph: string | null = null;
    let rawInscription: string | null = null;
    let uncertainties: string[] = [];
    let clientId: string | null = null;
    let remoteSepulturaId: number | null = null;
    let people: PersonWithPhotoAssignment[] = [];
    let primaryFile: Blob | null = null;
    const portraitFiles: Blob[] = [];

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      street = (formData.get("street") as string) || null;
      streetNumber = (formData.get("streetNumber") as string) || null;
      clientId = (formData.get("clientId") as string) || null;
      const sepulturaIdRaw = formData.get("sepulturaId");
      if (typeof sepulturaIdRaw === "string" && sepulturaIdRaw.trim()) {
        remoteSepulturaId = Number(sepulturaIdRaw);
      }
      sharedEpitaph = (formData.get("sharedEpitaph") as string) || null;
      rawInscription = (formData.get("rawInscription") as string) || null;

      const uncertaintiesRaw = formData.get("uncertainties");
      if (uncertaintiesRaw && typeof uncertaintiesRaw === "string") {
        try {
          uncertainties = JSON.parse(uncertaintiesRaw);
        } catch {
          uncertainties = [uncertaintiesRaw];
        }
      }

      const peopleRaw = formData.get("people");
      if (peopleRaw && typeof peopleRaw === "string") {
        people = JSON.parse(peopleRaw);
      }

      // Foto principal de la lápida
      const pFile = formData.get("primaryPhoto") || formData.get("photo");
      if (pFile instanceof Blob && pFile.size > 0) {
        primaryFile = pFile;
      }

      // Múltiples fotos de difuntos
      const portraitEntries = [
        ...formData.getAll("portraitPhotos"),
        ...formData.getAll("detailPhotos"),
        ...formData.getAll("detailPhoto"),
      ];

      for (const entry of portraitEntries) {
        if (entry instanceof Blob && entry.size > 0) {
          portraitFiles.push(entry);
        }
      }
    } else {
      // Soporte para JSON body
      const body = await req.json();
      street = body.street ?? null;
      streetNumber = body.streetNumber ?? null;
      clientId = body.clientId ?? null;
      remoteSepulturaId =
        body.sepulturaId == null ? null : Number(body.sepulturaId);
      sharedEpitaph = body.sharedEpitaph ?? null;
      rawInscription = body.rawInscription ?? null;
      uncertainties = Array.isArray(body.uncertainties) ? body.uncertainties : [];
      people = Array.isArray(body.people) ? body.people : [];
    }

    // Validación: al menos una persona con nombre o apellidos
    if (!Array.isArray(people) || people.length === 0) {
      return NextResponse.json(
        { error: "Se requiere al menos una persona fallecida para guardar la ficha." },
        { status: 400 }
      );
    }

    const validPeople = people.filter(
      (p) => (p.givenName && p.givenName.trim().length > 0) || (p.surnames && p.surnames.trim().length > 0)
    );

    if (validPeople.length === 0) {
      return NextResponse.json(
        { error: "Cada ficha debe tener al menos nombre o apellidos para poder guardarse." },
        { status: 400 }
      );
    }

    if (
      (clientId !== null &&
        (typeof clientId !== "string" ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientId))) ||
      (remoteSepulturaId !== null &&
        (!Number.isSafeInteger(remoteSepulturaId) || remoteSepulturaId <= 0))
    ) {
      return NextResponse.json(
        { error: "El identificador de captura o sepultura no es válido." },
        { status: 400 }
      );
    }

    if (clientId) {
      const [existingStone] = await db
        .select()
        .from(stones)
        .where(eq(stones.clientId, clientId));
      if (existingStone) {
        const existingRecords = await db
          .select()
          .from(records)
          .where(eq(records.stoneId, existingStone.id))
          .orderBy(records.orderIndex);
        const existingPhotos = await db
          .select()
          .from(photos)
          .where(eq(photos.stoneId, existingStone.id))
          .orderBy(photos.id);
        return NextResponse.json(
          {
            success: true,
            duplicate: true,
            stone: existingStone,
            records: existingRecords,
            photos: existingPhotos.map((photo) => ({
              id: photo.id,
              type: photo.type,
              url: `/api/photos/${photo.id}`,
            })),
          },
          { status: 200 }
        );
      }
    }

    // 1. Guardar la lápida (stone)
    const [insertedStone] = await db
      .insert(stones)
      .values({
        clientId,
        remoteSepulturaId,
        syncStatus: remoteSepulturaId ? "pending" : "not_required",
        street: street ? street.trim() : null,
        streetNumber: streetNumber ? streetNumber.trim() : null,
        sharedEpitaph: sharedEpitaph ? sharedEpitaph.trim() : null,
        rawInscription: rawInscription ? rawInscription.trim() : null,
        uncertainties,
      })
      .returning();

    // 2. Guardar las fotos en disco (data/photos/) y en la tabla photos
    const photosDir = path.resolve(process.cwd(), "data", "photos");
    const savedPhotos: Array<{ id: number; type: "primary" | "detail"; url: string }> = [];
    const savedPortraitIds: number[] = [];

    const savePhotoFile = async (file: Blob, type: "primary" | "detail", suffix = "") => {
      const extension = file.type.includes("png") ? "png" : "jpg";
      const randomStr = crypto.randomBytes(6).toString("hex");
      const filename = `stone-${insertedStone.id}-${type}${suffix ? `-${suffix}` : ""}-${randomStr}.${extension}`;
      const fullPath = path.join(photosDir, filename);

      const buffer = Buffer.from(await file.arrayBuffer());
      await fs.writeFile(fullPath, buffer);

      const [photoRecord] = await db
        .insert(photos)
        .values({
          stoneId: insertedStone.id,
          type,
          filePath: fullPath,
        })
        .returning();

      savedPhotos.push({
        id: photoRecord.id,
        type: photoRecord.type,
        url: `/api/photos/${photoRecord.id}`,
      });

      return photoRecord.id;
    };

    if (primaryFile) {
      await savePhotoFile(primaryFile, "primary");
    }

    // Guardar cada foto de difunto capturada
    for (let i = 0; i < portraitFiles.length; i++) {
      const portraitId = await savePhotoFile(portraitFiles[i], "detail", `difunto-${i + 1}`);
      savedPortraitIds.push(portraitId);
    }

    // 3. Guardar las fichas (records) asociadas y vincular la foto del difunto asignada
    const createdRecords = [];
    for (let index = 0; index < validPeople.length; index++) {
      const person = validPeople[index];

      // Determinar qué foto le corresponde a esta persona
      let assignedPhotoId: number | null = null;
      if (typeof person.photoIndex === "number" && person.photoIndex >= 0 && person.photoIndex < savedPortraitIds.length) {
        assignedPhotoId = savedPortraitIds[person.photoIndex];
      } else if (validPeople.length === 1 && savedPortraitIds.length === 1) {
        // Si hay una sola persona y una sola foto de difunto, se asigna automáticamente
        assignedPhotoId = savedPortraitIds[0];
      }

      const [newRecord] = await db
        .insert(records)
        .values({
          stoneId: insertedStone.id,
          photoId: assignedPhotoId,
          orderIndex: index,
          givenName: person.givenName ? person.givenName.trim() : null,
          surnames: person.surnames ? person.surnames.trim() : null,
          birthDate: person.birthDate ? person.birthDate.trim() : null,
          birthDateIso: person.birthDateIso ? person.birthDateIso.trim() : null,
          deathDate: person.deathDate ? person.deathDate.trim() : null,
          deathDateIso: person.deathDateIso ? person.deathDateIso.trim() : null,
          age: person.age ? person.age.trim() : null,
          ageYears:
            person.ageYears !== null && person.ageYears !== undefined
              ? Number(person.ageYears)
              : null,
          epitaph: person.epitaph ? person.epitaph.trim() : null,
        })
        .returning();
      createdRecords.push(newRecord);
    }

    return NextResponse.json(
      {
        success: true,
        stone: insertedStone,
        records: createdRecords,
        photos: savedPhotos,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Error al guardar la lápida y sus fichas:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Error interno al guardar la lápida.",
      },
      { status: 500 }
    );
  }
}
