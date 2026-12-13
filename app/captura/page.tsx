import { CaptureSession } from "@/components/capture/CaptureSession";

export const metadata = {
  title: "Captura de Lápida - Antigravity",
  description: "Captura, lectura con Gemini y revisión de inscripciones de lápidas funerarias.",
};

type CapturaPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstValue(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

export default async function CapturaPage({ searchParams }: CapturaPageProps) {
  const query = await searchParams;
  const rawSepulturaId = firstValue(query.sepulturaId);
  const sepulturaId =
    rawSepulturaId && /^[1-9]\d*$/.test(rawSepulturaId) && Number.isSafeInteger(Number(rawSepulturaId))
      ? rawSepulturaId
      : null;
  const street = firstValue(query.street) ?? "";
  const streetNumber = firstValue(query.streetNumber) ?? "";

  if (rawSepulturaId && !sepulturaId) {
    return (
      <p className="mx-auto max-w-xl rounded-lg bg-red-50 p-4 text-red-800" role="alert">
        El identificador de sepultura recibido desde el mapa no es válido.
      </p>
    );
  }

  return (
    <div className="py-1">
      <CaptureSession
        key={sepulturaId ?? "local"}
        sepulturaId={sepulturaId}
        initialStreet={street}
        initialStreetNumber={streetNumber}
      />
    </div>
  );
}
