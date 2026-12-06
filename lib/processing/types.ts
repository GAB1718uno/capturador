/**
 * Contrato de extracción para una persona fallecida.
 * Un campo vacío es un dato válido (null), no un fallo de lectura.
 */
export type PersonExtraction = {
  givenName: string | null; // nombre de pila
  surnames: string | null; // apellidos, en el orden grabado
  birthDate: string | null; // tal como está grabado
  birthDateIso: string | null; // YYYY-MM-DD solo si es unívoco
  deathDate: string | null; // fecha de defunción grabada
  deathDateIso: string | null; // YYYY-MM-DD solo si es unívoco
  age: string | null; // tal como está grabada ("72 años"); null si no figura
  ageYears: number | null; // entero solo si es unívoco
  epitaph: string | null; // solo si el texto es de esa persona
};

/**
 * Contrato de extracción completa de una lápida.
 * Calle y número no forman parte de este contrato.
 * La sesión los guarda aparte y la API de fichas los escribe en la lápida.
 */
export type GravestoneExtraction = {
  people: PersonExtraction[]; // uno por fallecido; nunca se fusionan
  sharedEpitaph: string | null; // verso o dedicatoria de toda la piedra
  rawInscription: string | null; // transcripción cruda de lo visible en la piedra
  uncertainties: string[]; // dudas de lectura reales; no notas de campos ausentes
};

export interface ProcessedImage {
  buffer: Buffer;
  mimeType: string;
}

/**
 * Adaptador que aísla el SDK de visión (Gemini inicialmente).
 */
export interface VisionProvider {
  extract(images: ProcessedImage[]): Promise<GravestoneExtraction>;
}
