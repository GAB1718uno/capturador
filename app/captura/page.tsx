import { CaptureSession } from "@/components/capture/CaptureSession";

export const metadata = {
  title: "Captura de Lápida - Antigravity",
  description: "Captura, lectura con Gemini y revisión de inscripciones de lápidas funerarias.",
};

export default function CapturaPage() {
  return (
    <div className="py-1">
      <CaptureSession />
    </div>
  );
}
