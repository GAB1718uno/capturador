import { GravestoneExtraction, PersonExtraction } from "./types";

/**
 * Recorta espacios en blanco. Si la cadena queda vacía, devuelve null.
 */
function trimString(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Valida si una cadena cumple con el formato estricto ISO YYYY-MM-DD y corresponde a una fecha real del calendario.
 */
function validateIsoDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return null;

  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);

  if (year < 1000 || year > 2100) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;

  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * Calcula la edad en años cumplidos entre dos fechas ISO YYYY-MM-DD.
 */
function calculateAgeYears(birthIso: string, deathIso: string): number | null {
  const [bYear, bMonth, bDay] = birthIso.split("-").map(Number);
  const [dYear, dMonth, dDay] = deathIso.split("-").map(Number);

  let years = dYear - bYear;
  if (dMonth < bMonth || (dMonth === bMonth && dDay < bDay)) {
    years--;
  }

  return years >= 0 && years < 130 ? years : null;
}

/**
 * Determina si un texto de duda solo afirma que un campo no figura / está ausente.
 * Estas notas se descartan porque un campo vacío es un dato válido y normal, no un fallo de lectura.
 */
function isMissingFieldNote(text: string): boolean {
  const lower = text.toLowerCase();
  const missingKeywords = [
    "no figura",
    "no aparece",
    "no consta",
    "no se indica",
    "no se especifica",
    "no se menciona",
    "no hay fecha",
    "no hay edad",
    "no hay epitafio",
    "falta fecha",
    "falta la fecha",
    "falta edad",
    "falta el epitafio",
    "sin fecha",
    "sin edad",
    "sin epitafio",
    "no se incluye",
    "ausencia de",
    "not provided",
    "not present",
    "missing",
  ];

  // Si contiene indicación de texto ilegible o duda de corte/atribución, NO es una simple nota de campo ausente
  const realDoubtKeywords = [
    "ilegible",
    "no se lee",
    "dudoso",
    "duda",
    "borroso",
    "erosion",
    "dañad",
    "entre dos nombres",
    "atribución",
    "corte",
    "separación",
  ];

  const hasRealDoubt = realDoubtKeywords.some((kw) => lower.includes(kw));
  if (hasRealDoubt) return false;

  return missingKeywords.some((kw) => lower.includes(kw));
}

/**
 * Normaliza la extracción devuelta por el proveedor de visión:
 * - Recorta strings.
 * - Valida ISO y deja la fecha grabada intacta si el día o el mes son ambiguos.
 * - No rellena fechas, edad ni epitafio que no estén en la piedra.
 * - Edad calculada: solo si ageYears viene vacío y las dos fechas ISO están completas.
 *   Si falta alguna fecha, la edad sigue null.
 * - Quita de uncertainties cualquier nota que solo diga que un campo no figura.
 * - Descarta entradas de people sin nombre ni apellidos.
 */
export function normalizeExtraction(raw: GravestoneExtraction): GravestoneExtraction {
  const normalizedPeople: PersonExtraction[] = (raw.people || [])
    .map((person) => {
      const givenName = trimString(person.givenName);
      const surnames = trimString(person.surnames);

      // Fechas grabadas se dejan intactas (solo trim)
      const birthDate = trimString(person.birthDate);
      const deathDate = trimString(person.deathDate);

      // Fechas ISO se validan estrictamente; si son ambiguas o incompletas quedan null
      const birthDateIso = validateIsoDate(person.birthDateIso);
      const deathDateIso = validateIsoDate(person.deathDateIso);

      let age = trimString(person.age);
      let ageYears =
        typeof person.ageYears === "number" && !isNaN(person.ageYears)
          ? person.ageYears
          : null;

      // Cálculo de edad: solo si ageYears viene vacío y las dos fechas ISO están completas
      if (ageYears === null && birthDateIso !== null && deathDateIso !== null) {
        const calculated = calculateAgeYears(birthDateIso, deathDateIso);
        if (calculated !== null) {
          ageYears = calculated;
          age = `${calculated} años (calculada)`;
        }
      } else if (ageYears === null && (birthDateIso === null || deathDateIso === null)) {
        // Si falta una fecha y no había edad grabada, la edad sigue null
        if (!person.age) {
          age = null;
        }
      }

      const epitaph = trimString(person.epitaph);

      return {
        givenName,
        surnames,
        birthDate,
        birthDateIso,
        deathDate,
        deathDateIso,
        age,
        ageYears,
        epitaph,
      };
    })
    // Descarta entradas de people sin nombre ni apellidos
    .filter((person) => person.givenName !== null || person.surnames !== null);

  const sharedEpitaph = trimString(raw.sharedEpitaph);
  const rawInscription = trimString(raw.rawInscription);

  // Filtrar uncertainties eliminando las que solo dicen que un campo no figura
  const uncertainties = (raw.uncertainties || [])
    .map((u) => trimString(u))
    .filter((u): u is string => u !== null && !isMissingFieldNote(u));

  return {
    people: normalizedPeople,
    sharedEpitaph,
    rawInscription,
    uncertainties,
  };
}
