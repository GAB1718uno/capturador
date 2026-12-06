import Link from "next/link";
import { db, ensureDbInitialized } from "@/lib/db";
import { records, stones } from "@/lib/db/schema";
import { inArray } from "drizzle-orm";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await ensureDbInitialized();

  const allRecords = await db.select().from(records);

  interface SharedRecordInfo {
    id: number;
    fullName: string;
  }

  let recordItems: Array<{
    id: number;
    stoneId: number;
    photoId: number | null;
    givenName: string | null;
    surnames: string | null;
    street: string | null;
    streetNumber: string | null;
    age: string | null;
    ageYears: number | null;
    otherPeople: SharedRecordInfo[];
  }> = [];

  if (allRecords.length > 0) {
    const stoneIds = Array.from(new Set(allRecords.map((r) => r.stoneId)));
    const allStones = await db
      .select()
      .from(stones)
      .where(inArray(stones.id, stoneIds));

    const stoneMap = new Map<number, (typeof allStones)[0]>();
    for (const s of allStones) {
      stoneMap.set(s.id, s);
    }

    const stoneRecordsMap = new Map<number, typeof allRecords>();
    for (const r of allRecords) {
      const list = stoneRecordsMap.get(r.stoneId) || [];
      list.push(r);
      stoneRecordsMap.set(r.stoneId, list);
    }

    recordItems = allRecords.map((r) => {
      const stone = stoneMap.get(r.stoneId);
      const allOnStone = stoneRecordsMap.get(r.stoneId) || [];
      const otherPeople = allOnStone
        .filter((other) => other.id !== r.id)
        .map((other) => ({
          id: other.id,
          fullName:
            [other.surnames, other.givenName].filter(Boolean).join(", ") ||
            `Ficha #${other.id}`,
        }));

      return {
        id: r.id,
        stoneId: r.stoneId,
        photoId: r.photoId ?? null,
        givenName: r.givenName,
        surnames: r.surnames,
        street: stone?.street ?? null,
        streetNumber: stone?.streetNumber ?? null,
        age: r.age,
        ageYears: r.ageYears,
        otherPeople,
      };
    });

    recordItems.sort((a, b) => b.id - a.id);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Registro de Sepulturas
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Fichas catalogadas de lápidas e inscripciones funerarias.
          </p>
        </div>
        <Link
          href="/captura"
          className="inline-flex items-center justify-center rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition"
        >
          + Nueva captura
        </Link>
      </div>

      {recordItems.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-12 text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
            <svg
              className="w-6 h-6"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
              />
            </svg>
          </div>
          <h3 className="text-sm font-semibold text-slate-800">
            No hay fichas registradas todavía
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Inicia una nueva captura con la cámara de tu móvil o sube una imagen
            de archivo para catalogar una sepultura.
          </p>
          <Link
            href="/captura"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition"
          >
            Comenzar captura &rarr;
          </Link>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50/75">
              <tr>
                <th
                  scope="col"
                  className="px-6 py-3.5 text-left text-xs font-semibold tracking-wider text-slate-600 uppercase"
                >
                  Fallecido (Apellidos, Nombre)
                </th>
                <th
                  scope="col"
                  className="px-6 py-3.5 text-left text-xs font-semibold tracking-wider text-slate-600 uppercase"
                >
                  Sepultura
                </th>
                <th
                  scope="col"
                  className="px-6 py-3.5 text-left text-xs font-semibold tracking-wider text-slate-600 uppercase"
                >
                  Edad
                </th>
                <th
                  scope="col"
                  className="px-6 py-3.5 text-left text-xs font-semibold tracking-wider text-slate-600 uppercase"
                >
                  Lápida compartida
                </th>
                <th scope="col" className="relative px-6 py-3.5 text-right">
                  <span className="sr-only">Ver ficha</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {recordItems.map((item) => {
                const fullName = [item.surnames, item.givenName]
                  .filter(Boolean)
                  .join(", ");
                const hasLocation = item.street || item.streetNumber;
                const locationText = hasLocation
                  ? [item.street, item.streetNumber]
                      .filter(Boolean)
                      .join(", n.º ")
                  : null;

                const ageText = item.ageYears
                  ? `${item.ageYears} años`
                  : (item.age ?? null);

                return (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-6 py-4 text-sm font-semibold text-slate-900">
                      <div className="flex items-center gap-3">
                        {item.photoId ? (
                          <div className="w-10 h-10 rounded-full overflow-hidden border border-amber-300 bg-amber-50 shrink-0 shadow-xs">
                            <img
                              src={`/api/photos/${item.photoId}`}
                              alt={fullName || "Foto del fallecido"}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 shrink-0">
                            <svg
                              className="w-5 h-5"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="1.5"
                                d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                              />
                            </svg>
                          </div>
                        )}
                        <Link
                          href={`/fichas/${item.id}`}
                          className="hover:text-blue-600 transition"
                        >
                          {fullName || "Sin nombre registrado"}
                        </Link>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600">
                      {locationText ? (
                        <span>{locationText}</span>
                      ) : (
                        <span className="text-slate-400 font-normal italic">
                          No indicada
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600">
                      {ageText ? (
                        <span className="font-medium text-slate-800">
                          {ageText}
                        </span>
                      ) : (
                        <span className="text-slate-300 font-normal">—</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-600">
                      {item.otherPeople.length > 0 ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="text-xs font-medium text-slate-500">
                            Comparte lápida con:
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {item.otherPeople.map((other) => (
                              <Link
                                key={other.id}
                                href={`/fichas/${other.id}`}
                                className="inline-flex items-center text-xs font-medium text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded-md transition"
                              >
                                {other.fullName}
                              </Link>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Piedra individual
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right text-sm font-medium whitespace-nowrap">
                      <Link
                        href={`/fichas/${item.id}`}
                        className="text-blue-600 hover:text-blue-900 text-xs font-semibold"
                      >
                        Ver ficha &rarr;
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
