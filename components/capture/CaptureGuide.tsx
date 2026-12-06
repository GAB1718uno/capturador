import React from "react";

interface CaptureGuideProps {
  step: "primary" | "detail";
}

export function CaptureGuide({ step }: CaptureGuideProps) {
  if (step === "detail") {
    return (
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between p-4 z-10">
        {/* Banner superior */}
        <div className="rounded-full bg-black/60 px-4 py-1.5 backdrop-blur-xs text-center">
          <span className="text-xs font-medium text-amber-200">
            Foto del fallecido (opcional): Retrato, cerámica o medalla
          </span>
        </div>

        {/* Guía de encuadre ovalada/retrato */}
        <div className="relative w-3/5 h-1/2 rounded-3xl border-2 border-dashed border-amber-400/90 bg-amber-500/10 flex items-center justify-center shadow-lg">
          <div className="text-center px-4">
            <span className="text-xs font-semibold text-white drop-shadow-md">
              Centra el rostro o retrato del fallecido
            </span>
          </div>
          {/* Esquinas guía */}
          <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-amber-400 -mt-1 -ml-1"></div>
          <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-amber-400 -mt-1 -mr-1"></div>
          <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-amber-400 -mb-1 -ml-1"></div>
          <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-amber-400 -mb-1 -mr-1"></div>
        </div>

        {/* Consejo inferior */}
        <div className="rounded-lg bg-black/60 px-3 py-1.5 backdrop-blur-xs text-center max-w-xs">
          <p className="text-[11px] text-white/90">
            Evita reflejos de luz o sombras directas sobre la foto de cerámica
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between p-4 z-10">
      {/* Banner superior */}
      <div className="rounded-full bg-black/60 px-4 py-1.5 backdrop-blur-xs text-center">
        <span className="text-xs font-medium text-white">
          Foto principal: Encuadre de toda la lápida
        </span>
      </div>

      {/* Guía de encuadre completa */}
      <div className="relative w-11/12 h-3/5 rounded-2xl border-2 border-white/60 bg-white/5 flex items-center justify-center">
        <div className="text-center px-4">
          <span className="text-xs font-medium text-white/90 drop-shadow-md">
            Centra la lápida en este recuadro
          </span>
        </div>
        {/* Esquinas guía */}
        <div className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-white -mt-1 -ml-1"></div>
        <div className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-white -mt-1 -mr-1"></div>
        <div className="absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 border-white -mb-1 -ml-1"></div>
        <div className="absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 border-white -mb-1 -mr-1"></div>
      </div>

      {/* Consejos inferiores */}
      <div className="rounded-lg bg-black/60 px-3 py-1.5 backdrop-blur-xs text-center max-w-xs">
        <p className="text-[11px] text-white/80">
          Evita sombras fuertes o reflejos directos sobre la piedra
        </p>
      </div>
    </div>
  );
}
