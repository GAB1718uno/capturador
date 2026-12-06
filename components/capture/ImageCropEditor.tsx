"use client";

import React, { useState } from "react";
import { CapturedImage } from "./CameraView";

interface ImageCropEditorProps {
  image: CapturedImage;
  onApply: (image: CapturedImage) => void;
  onCancel: () => void;
}

export function ImageCropEditor({ image, onApply, onCancel }: ImageCropEditorProps) {
  const [dimensions, setDimensions] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [horizontalPosition, setHorizontalPosition] = useState(50);
  const [verticalPosition, setVerticalPosition] = useState(50);
  const [isApplying, setIsApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyCrop = async () => {
    if (!dimensions || isApplying) return;

    setIsApplying(true);
    setError(null);

    try {
      const cropWidth = Math.round(dimensions.width / zoom);
      const cropHeight = Math.round(dimensions.height / zoom);
      const sourceX = Math.round(
        (dimensions.width - cropWidth) * (horizontalPosition / 100)
      );
      const sourceY = Math.round(
        (dimensions.height - cropHeight) * (verticalPosition / 100)
      );
      const canvas = document.createElement("canvas");
      canvas.width = cropWidth;
      canvas.height = cropHeight;

      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("No se pudo preparar el recorte de la imagen.");
      }

      const source = new Image();
      source.src = image.previewUrl;
      await source.decode();
      context.drawImage(
        source,
        sourceX,
        sourceY,
        cropWidth,
        cropHeight,
        0,
        0,
        cropWidth,
        cropHeight
      );

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => {
            if (result) resolve(result);
            else reject(new Error("No se pudo generar la imagen recortada."));
          },
          "image/jpeg",
          0.85
        );
      });

      const file = new File([blob], image.file.name.replace(/\.[^.]+$/, ".jpg"), {
        type: "image/jpeg",
      });
      onApply({ blob, file, previewUrl: URL.createObjectURL(blob) });
      URL.revokeObjectURL(image.previewUrl);
    } catch (cropError) {
      setError(
        cropError instanceof Error
          ? cropError.message
          : "No se pudo recortar la imagen."
      );
      setIsApplying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="crop-title"
        className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-5 shadow-2xl"
      >
        <div>
          <h2 id="crop-title" className="text-lg font-bold text-slate-900">
            Recortar fotografía
          </h2>
          <p className="text-xs text-slate-500">
            Ajusta el zoom y mueve el encuadre para elegir qué parte conservar.
          </p>
        </div>

        <div className="overflow-hidden rounded-xl bg-slate-900">
          <div
            className="relative mx-auto w-full overflow-hidden"
            style={{ aspectRatio: dimensions ? `${dimensions.width} / ${dimensions.height}` : "4 / 3" }}
          >
            <img
              src={image.previewUrl}
              alt="Vista previa del recorte"
              onLoad={(event) =>
                setDimensions({
                  width: event.currentTarget.naturalWidth,
                  height: event.currentTarget.naturalHeight,
                })
              }
              draggable={false}
              className="absolute max-w-none select-none"
              style={{
                width: `${zoom * 100}%`,
                height: `${zoom * 100}%`,
                left: `${-((zoom - 1) * horizontalPosition)}%`,
                top: `${-((zoom - 1) * verticalPosition)}%`,
              }}
            />
          </div>
        </div>

        <label className="block text-xs font-medium text-slate-700">
          Zoom: {zoom.toFixed(1)}×
          <input
            type="range"
            min="1"
            max="3"
            step="0.1"
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
            className="mt-1 w-full accent-blue-600"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-slate-700">
            Horizontal
            <input
              type="range"
              min="0"
              max="100"
              value={horizontalPosition}
              disabled={zoom === 1}
              onChange={(event) => setHorizontalPosition(Number(event.target.value))}
              className="mt-1 w-full accent-blue-600 disabled:opacity-40"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Vertical
            <input
              type="range"
              min="0"
              max="100"
              value={verticalPosition}
              disabled={zoom === 1}
              onChange={(event) => setVerticalPosition(Number(event.target.value))}
              className="mt-1 w-full accent-blue-600 disabled:opacity-40"
            />
          </label>
        </div>

        {error && (
          <p role="alert" className="text-xs text-red-600">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isApplying}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={applyCrop}
            disabled={!dimensions || isApplying}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {isApplying ? "Recortando..." : "Usar recorte"}
          </button>
        </div>
      </section>
    </div>
  );
}
