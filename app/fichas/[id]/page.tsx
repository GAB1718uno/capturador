import Link from "next/link";
import { notFound } from "next/navigation";
import { db, ensureDbInitialized } from "@/lib/db";
import { records, stones, photos } from "@/lib/db/schema";
import { eq, and, ne } from "drizzle-orm";
import { RecordEditor } from "@/components/capture/RecordEditor";

interface FichaPageProps {
  params: Promise<{ id: string }>;
}

export const dynamic = "force-dynamic";

export default async function FichaPage({ params }: FichaPageProps) {
  await ensureDbInitialized();

  const { id } = await params;
  const recordId = parseInt(id, 10);
  if (isNaN(recordId)) {
    notFound();
  }

  const [record] = await db
    .select()
    .from(records)
    .where(eq(records.id, recordId));

  if (!record) {
    notFound();
  }

  const [stone] = await db
    .select()
    .from(stones)
    .where(eq(stones.id, record.stoneId));

  const stonePhotos = await db
    .select()
    .from(photos)
    .where(eq(photos.stoneId, record.stoneId))
    .orderBy(photos.id);

  const otherPeople = await db
    .select()
    .from(records)
    .where(and(eq(records.stoneId, record.stoneId), ne(records.id, record.id)))
    .orderBy(records.orderIndex);

  // Identificar la foto del fallecido si está vinculada a esta ficha
  const portraitPhoto = record.photoId
    ? stonePhotos.find((p) => p.id === record.photoId)
    : undefined;

  // Fotos de la sepultura general (excluyendo el retrato del difunto si se muestra en cabecera)
  const primaryPhoto = [...stonePhotos].reverse().find((p) => p.type === "primary");
  const generalPhotos = primaryPhoto ? [primaryPhoto] : [];

  const fullName = [record.surnames, record.givenName].filter(Boolean).join(", ");
  const locationText =
    stone?.street || stone?.streetNumber
      ? [stone.street, stone.streetNumber].filter(Boolean).join(", n.º ")
      : "Ubicación no especificada";

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Navegación de retorno */}
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          &larr; Volver al listado
        </Link>
        <div className="flex items-center gap-3">
          <RecordEditor
            record={{
              id: record.id,
              givenName: record.givenName,
              surnames: record.surnames,
              birthDate: record.birthDate,
              birthDateIso: record.birthDateIso,
              deathDate: record.deathDate,
              deathDateIso: record.deathDateIso,
              age: record.age,
              ageYears: record.ageYears,
              epitaph: record.epitaph,
            }}
            stone={{
              street: stone?.street ?? null,
              streetNumber: stone?.streetNumber ?? null,
              sharedEpitaph: stone?.sharedEpitaph ?? null,
              rawInscription: stone?.rawInscription ?? null,
              uncertainties: stone?.uncertainties ?? [],
            }}
            portraitPhotoUrl={
              portraitPhoto ? `/api/photos/${portraitPhoto.id}` : null
            }
            primaryPhotoUrl={
              primaryPhoto ? `/api/photos/${primaryPhoto.id}` : null
            }
          />
          <span className="text-xs text-slate-400">Ficha #{record.id}</span>
        </div>
      </div>

      {/* Tarjeta Principal de la Ficha con Retrato del Fallecido */}
      <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xs border border-slate-200 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          {portraitPhoto && (
            <div className="relative w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden border-2 border-amber-300 bg-amber-50 shadow-sm shrink-0">
              <img
                src={`/api/photos/${portraitPhoto.id}`}
                alt={fullName || "Fotografía del difunto"}
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-1 inset-x-1 text-center rounded bg-black/60 py-0.5 text-[9px] font-semibold text-white backdrop-blur-xs">
                Foto del fallecido
              </span>
            </div>
          )}

          <div>
            <span className="inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 mb-2">
              Fallecido
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {fullName || "Sin nombre registrado"}
            </h1>
            <p className="text-sm font-medium text-slate-500 mt-1">
              Sepultura: <span className="text-slate-800">{locationText}</span>
            </p>
          </div>
        </div>

        {/* Campos que SOLO se muestran si tienen valor */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-100 pt-5">
          {record.birthDate && (
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-100">
              <span className="block text-xs font-medium text-slate-500">
                Nacimiento (grabado)
              </span>
              <span className="block text-base font-semibold text-slate-900 mt-0.5">
                {record.birthDate}
              </span>
              {record.birthDateIso && (
                <span className="text-[11px] text-slate-400">
                  ISO: {record.birthDateIso}
                </span>
              )}
            </div>
          )}

          {record.deathDate && (
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-100">
              <span className="block text-xs font-medium text-slate-500">
                Fallecimiento (grabado)
              </span>
              <span className="block text-base font-semibold text-slate-900 mt-0.5">
                {record.deathDate}
              </span>
              {record.deathDateIso && (
                <span className="text-[11px] text-slate-400">
                  ISO: {record.deathDateIso}
                </span>
              )}
            </div>
          )}

          {(record.age || record.ageYears) && (
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-100">
              <span className="block text-xs font-medium text-slate-500">
                Edad
              </span>
              <span className="block text-base font-semibold text-slate-900 mt-0.5">
                {record.ageYears ? `${record.ageYears} años` : record.age}
              </span>
              {record.age && record.ageYears && record.age !== `${record.ageYears} años` && (
                <span className="text-[11px] text-slate-400">
                  Fórmula grabada: {record.age}
                </span>
              )}
            </div>
          )}

          {record.epitaph && (
            <div className="rounded-xl bg-slate-50 p-4 border border-slate-100 sm:col-span-2">
              <span className="block text-xs font-medium text-slate-500">
                Epitafio personal
              </span>
              <p className="text-sm italic font-medium text-slate-800 mt-1">
                &ldquo;{record.epitaph}&rdquo;
              </p>
            </div>
          )}
        </div>

        {/* Epitafio compartido de la lápida */}
        {stone?.sharedEpitaph && (
          <div className="rounded-xl bg-blue-50/60 p-4 border border-blue-100">
            <span className="block text-xs font-semibold text-blue-900">
              Epitafio común de la lápida
            </span>
            <p className="text-sm italic text-blue-800 mt-1">
              &ldquo;{stone.sharedEpitaph}&rdquo;
            </p>
          </div>
        )}

        {/* Fotos de la lápida completa */}
        {generalPhotos.length > 0 && (
          <div className="border-t border-slate-100 pt-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Fotografía de la lápida completa
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {generalPhotos.map((photo) => (
                <div
                  key={photo.id}
                  className="relative rounded-xl overflow-hidden border border-slate-200 aspect-3/4 bg-slate-100"
                >
                  <img
                    src={`/api/photos/${photo.id}`}
                    alt="Foto completa de la lápida"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute bottom-1.5 left-1.5 rounded bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
                    Lápida general
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Otras personas de la misma piedra */}
        {otherPeople.length > 0 && (
          <div className="border-t border-slate-100 pt-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Otras personas en la misma sepultura ({otherPeople.length})
            </h3>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
              {otherPeople.map((other) => {
                const otherName = [other.surnames, other.givenName]
                  .filter(Boolean)
                  .join(", ");
                return (
                  <div
                    key={other.id}
                    className="flex items-center justify-between p-3.5 hover:bg-slate-50 transition"
                  >
                    <div className="flex items-center gap-3">
                      {other.photoId ? (
                        <div className="w-9 h-9 rounded-full overflow-hidden border border-amber-300 bg-amber-50 shrink-0">
                          <img
                            src={`/api/photos/${other.photoId}`}
                            alt={otherName || "Foto"}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                          </svg>
                        </div>
                      )}
                      <div>
                        <span className="text-sm font-semibold text-slate-800">
                          {otherName || "Sin nombre"}
                        </span>
                        <div className="flex gap-2 text-xs text-slate-400 mt-0.5">
                          {other.deathDate && <span>† {other.deathDate}</span>}
                          {other.ageYears && <span>({other.ageYears} años)</span>}
                        </div>
                      </div>
                    </div>
                    <Link
                      href={`/fichas/${other.id}`}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-800"
                    >
                      Ver ficha &rarr;
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
