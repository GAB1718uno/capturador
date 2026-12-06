import { GoogleGenAI, Type, Schema } from "@google/genai";
import { GravestoneExtraction, ProcessedImage, VisionProvider } from "../types";
import { EXTRACTION_SYSTEM_INSTRUCTIONS, EXTRACTION_PROMPT } from "../prompt";

/**
 * Esquema JSON estricto para forzar la respuesta de Gemini a GravestoneExtraction.
 */
export const gravestoneJsonSchema: Schema = {
  type: Type.OBJECT,
  description: "Extracción estructurada de las inscripciones de una lápida funeraria.",
  properties: {
    people: {
      type: Type.ARRAY,
      description: "Uno por cada persona fallecida presente en la lápida; nunca se fusionan.",
      items: {
        type: Type.OBJECT,
        properties: {
          givenName: {
            type: Type.STRING,
            nullable: true,
            description: "Nombre de pila del fallecido. Null si no figura.",
          },
          surnames: {
            type: Type.STRING,
            nullable: true,
            description: "Apellidos en el orden grabado. Null si no figura.",
          },
          birthDate: {
            type: Type.STRING,
            nullable: true,
            description: "Fecha de nacimiento tal como está grabada en la piedra.",
          },
          birthDateIso: {
            type: Type.STRING,
            nullable: true,
            description: "Fecha de nacimiento en formato YYYY-MM-DD solo si es completamente unívoca.",
          },
          deathDate: {
            type: Type.STRING,
            nullable: true,
            description: "Fecha de defunción tal como está grabada en la piedra.",
          },
          deathDateIso: {
            type: Type.STRING,
            nullable: true,
            description: "Fecha de defunción en formato YYYY-MM-DD solo si es completamente unívoca.",
          },
          age: {
            type: Type.STRING,
            nullable: true,
            description: "Edad tal como está grabada (ej: '72 años'); null si no figura.",
          },
          ageYears: {
            type: Type.INTEGER,
            nullable: true,
            description: "Número entero de años solo si figura grabado de forma explícita.",
          },
          epitaph: {
            type: Type.STRING,
            nullable: true,
            description: "Verso o dedicatoria exclusivo de esta persona.",
          },
        },
        required: [
          "givenName",
          "surnames",
          "birthDate",
          "birthDateIso",
          "deathDate",
          "deathDateIso",
          "age",
          "ageYears",
          "epitaph",
        ],
      },
    },
    sharedEpitaph: {
      type: Type.STRING,
      nullable: true,
      description: "Verso, dedicatoria o plegaria común a toda la piedra.",
    },
    rawInscription: {
      type: Type.STRING,
      nullable: true,
      description: "Transcripción literal completa del texto visible en la lápida.",
    },
    uncertainties: {
      type: Type.ARRAY,
      description: "Dudas reales por texto erosionado, ilegible o atribución dudosa entre personas. NUNCA notas de campos que no figuran.",
      items: {
        type: Type.STRING,
      },
    },
  },
  required: ["people", "sharedEpitaph", "rawInscription", "uncertainties"],
};

export class GeminiVisionProvider implements VisionProvider {
  private client: GoogleGenAI;
  private model: string;

  constructor(apiKey?: string, model?: string) {
    const key = apiKey || process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error(
        "GEMINI_API_KEY no está configurada. Defínela en .env.local o en las variables de entorno."
      );
    }
    this.client = new GoogleGenAI({ apiKey: key });
    this.model = model || process.env.GEMINI_VISION_MODEL || "gemini-3.5-flash";
  }

  async extract(images: ProcessedImage[]): Promise<GravestoneExtraction> {
    if (!images || images.length === 0) {
      throw new Error("Se requiere al menos una imagen para procesar.");
    }

    // Preparar las partes inline con los buffers codificados en base64
    const inlineParts = images.map((img) => ({
      inlineData: {
        data: img.buffer.toString("base64"),
        mimeType: img.mimeType,
      },
    }));

    const response = await this.client.models.generateContent({
      model: this.model,
      contents: [
        ...inlineParts,
        { text: EXTRACTION_PROMPT },
      ],
      config: {
        systemInstruction: EXTRACTION_SYSTEM_INSTRUCTIONS,
        responseMimeType: "application/json",
        responseSchema: gravestoneJsonSchema,
      },
    });

    const responseText = response.text;
    if (!responseText) {
      throw new Error("El modelo de Gemini no devolvió contenido.");
    }

    try {
      const parsed = JSON.parse(responseText) as GravestoneExtraction;
      return parsed;
    } catch (parseError) {
      throw new Error(
        `Error al parsear el JSON generado por Gemini: ${parseError instanceof Error ? parseError.message : String(parseError)}`
      );
    }
  }
}
