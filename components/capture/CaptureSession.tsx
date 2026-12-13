"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CameraView, CapturedImage } from "./CameraView";
import { ImageCropEditor } from "./ImageCropEditor";
import { ExtractionReview } from "./ExtractionReview";
import { GravestoneExtraction, PersonExtraction } from "@/lib/processing/types";
import { PersonWithPhotoAssignment } from "@/app/api/records/route";
import { syncPendingCapture } from "@/lib/regnuevo-sync";

type SessionState =
  | "CAPTURING_PRIMARY"
  | "PREVIEW_CAPTURES"
  | "CAPTURING_DETAIL"
  | "PROCESSING"
  | "REVIEW_EXTRACTION"
  | "SUCCESS";

interface CaptureSessionProps {
  sepulturaId: string | null;
  initialStreet: string;
  initialStreetNumber: string;
}

type SaveResult =
  | { destination: "local"; stoneId: number; recordsCount: number; firstRecordId: number }
  | {
      destination: "regnuevo";
      sepulturaId: number;
      captureId: number;
      recordsCount: number;
    }
  | {
      destination: "queued";
      stoneId: number;
      sepulturaId: number;
      recordsCount: number;
    };

export function CaptureSession({
  sepulturaId,
  initialStreet,
  initialStreetNumber,
}: CaptureSessionProps) {
  const [state, setState] = useState<SessionState>("CAPTURING_PRIMARY");
  const [cropTarget, setCropTarget] = useState<
    { type: "primary" } | { type: "portrait"; index: number } | null
  >(null);

  // Ubicación de la sepultura (pertenece a la piedra)
  const [street, setStreet] = useState(initialStreet);
  const [streetNumber, setStreetNumber] = useState(initialStreetNumber);

  // Fotos de la sesión:
  // - primaryPhoto: foto general de la sepultura
  // - portraitPhotos: array de fotos individuales de los difuntos (para 1, 2, 3 o más personas)
  const [primaryPhoto, setPrimaryPhoto] = useState<CapturedImage | null>(null);
  const [portraitPhotos, setPortraitPhotos] = useState<CapturedImage[]>([]);

  // Datos extraídos por Gemini
  const [extraction, setExtraction] = useState<GravestoneExtraction | null>(null);

  // Estados de carga y error
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [savedResult, setSavedResult] = useState<SaveResult | null>(null);
  const clientCaptureId = useRef<string | null>(null);
  const [isRetryingSync, setIsRetryingSync] = useState(false);

  const retryPendingSync = useCallback(async (stoneId: number) => {
    setIsRetryingSync(true);
    try {
      const result = await syncPendingCapture(stoneId);
      setSavedResult((current) =>
        current?.destination === "queued" && current.stoneId === stoneId
          ? {
              destination: "regnuevo",
              sepulturaId: current.sepulturaId,
              captureId: result.captureId,
              recordsCount: result.recordsCount,
            }
          : current
      );
    } finally {
      setIsRetryingSync(false);
    }
  }, []);

  useEffect(() => {
    if (!sepulturaId) return;
    let active = true;

    const retryQueuedCaptures = async () => {
      try {
        const response = await fetch("/api/sync");
        if (!response.ok) return;
        const data = (await response.json()) as {
          pending?: Array<{ stoneId: number; sepulturaId: number | null }>;
        };
        for (const capture of data.pending ?? []) {
          if (!active) continue;
          try {
            const result = await syncPendingCapture(capture.stoneId);
            setSavedResult((current) =>
              current?.destination === "queued" && current.stoneId === capture.stoneId
                ? {
                    destination: "regnuevo",
                    sepulturaId: capture.sepulturaId!,
                    captureId: result.captureId,
                    recordsCount: result.recordsCount,
                  }
                : current
            );
          } catch (syncError) {
            console.error("La captura sigue pendiente de sincronización:", syncError);
          }
        }
      } catch (syncError) {
        console.error("No se pudo consultar la cola de sincronización:", syncError);
      }
    };

    void retryQueuedCaptures();
    window.addEventListener("online", retryQueuedCaptures);
    return () => {
      active = false;
      window.removeEventListener("online", retryQueuedCaptures);
    };
  }, [sepulturaId]);

  // Manejar cambio de ubicación desde CameraView o Review
  const handleLocationChange = (newStreet: string, newNumber: string) => {
    setStreet(newStreet);
    setStreetNumber(newNumber);
  };

  // Captura de foto principal finalizada
  const handlePrimaryCaptured = (captured: CapturedImage) => {
    if (primaryPhoto) URL.revokeObjectURL(primaryPhoto.previewUrl);
    setPrimaryPhoto(captured);
    setErrorMessage(null);
    setState("PREVIEW_CAPTURES");
  };

  // Captura de una foto de difunto finalizada (se añade al array de retratos)
  const handlePortraitCaptured = (captured: CapturedImage) => {
    setPortraitPhotos((prev) => [...prev, captured]);
    setErrorMessage(null);
    setState("PREVIEW_CAPTURES");
  };

  // Eliminar una foto de difunto del array
  const handleRemovePortrait = (indexToRemove: number) => {
    const portrait = portraitPhotos[indexToRemove];
    if (portrait) URL.revokeObjectURL(portrait.previewUrl);
    setPortraitPhotos((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  const handleApplyCrop = (croppedImage: CapturedImage) => {
    if (!cropTarget) return;

    if (cropTarget.type === "primary") {
      setPrimaryPhoto(croppedImage);
    } else {
      setPortraitPhotos((prev) =>
        prev.map((portrait, index) =>
          index === cropTarget.index ? croppedImage : portrait
        )
      );
    }

    setCropTarget(null);
  };

  // Enviar imágenes a procesar con Gemini a través de /api/process
  const handleProcessImages = async () => {
    if (!primaryPhoto) return;

    setState("PROCESSING");
    setErrorMessage(null);

    try {
      const formData = new FormData();
      formData.append("primaryPhoto", primaryPhoto.file);

      // Enviar las fotos de los difuntos
      portraitPhotos.forEach((portrait) => {
        formData.append("portraitPhotos", portrait.file);
      });

      const res = await fetch("/api/process", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Error al procesar las imágenes.");
      }

      setExtraction(data.extraction);
      setState("REVIEW_EXTRACTION");
    } catch (err: unknown) {
      console.error("Error en el procesado con Gemini:", err);
      const msg =
        err instanceof Error
          ? err.message
          : "Error inesperado al contactar con el servicio de lectura.";
      setErrorMessage(msg);
      setState("PREVIEW_CAPTURES");
    }
  };

  // Guardar la revisión en regnuevo cuando la sesión procede del mapa.
  const handleSaveRecords = async (finalData: {
    street: string;
    streetNumber: string;
    sharedEpitaph: string | null;
    rawInscription: string | null;
    uncertainties: string[];
    people: PersonWithPhotoAssignment[];
  }) => {
    if (!primaryPhoto) return;

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const formData = new FormData();
      formData.append("street", finalData.street);
      formData.append("streetNumber", finalData.streetNumber);
      if (sepulturaId) {
        clientCaptureId.current ??= crypto.randomUUID();
        formData.append("clientId", clientCaptureId.current);
        formData.append("sepulturaId", sepulturaId);
      }
      if (finalData.sharedEpitaph) {
        formData.append("sharedEpitaph", finalData.sharedEpitaph);
      }
      if (finalData.rawInscription) {
        formData.append("rawInscription", finalData.rawInscription);
      }
      formData.append("uncertainties", JSON.stringify(finalData.uncertainties));
      formData.append("people", JSON.stringify(finalData.people));

      // Adjuntar foto principal de la lápida
      formData.append("primaryPhoto", primaryPhoto.file);

      // Adjuntar todas las fotos de los difuntos en orden
      portraitPhotos.forEach((portrait) => {
        formData.append("portraitPhotos", portrait.file);
      });

      const res = await fetch("/api/records", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Error al guardar las fichas en la base de datos local.");
      }

      const localStoneId = Number(data.stone?.id);
      const recordsCount = Array.isArray(data.records) ? data.records.length : 0;
      if (!Number.isSafeInteger(localStoneId) || localStoneId <= 0 || recordsCount === 0) {
        throw new Error("La base local devolvió una confirmación de guardado no válida.");
      }

      if (sepulturaId) {
        setSavedResult({
          destination: "queued",
          stoneId: localStoneId,
          sepulturaId: Number(sepulturaId),
          recordsCount,
        });
        try {
          const syncResult = await syncPendingCapture(localStoneId);
          setSavedResult({
            destination: "regnuevo",
            sepulturaId: Number(sepulturaId),
            captureId: syncResult.captureId,
            recordsCount: syncResult.recordsCount,
          });
        } catch (syncError) {
          console.warn("La captura quedó en la cola local:", syncError);
        }
      } else {
        setSavedResult({
          destination: "local",
          stoneId: localStoneId,
          recordsCount,
          firstRecordId: data.records[0]?.id,
        });
      }
      setState("SUCCESS");
    } catch (err: unknown) {
      console.error("Error al guardar en el registro:", err);
      setErrorMessage(
        err instanceof Error ? err.message : "Error inesperado al guardar la lápida."
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Reiniciar la sesión por completo
  const resetSession = () => {
    if (primaryPhoto) URL.revokeObjectURL(primaryPhoto.previewUrl);
    portraitPhotos.forEach((portrait) => URL.revokeObjectURL(portrait.previewUrl));
    setPrimaryPhoto(null);
    setPortraitPhotos([]);
    setExtraction(null);
    setErrorMessage(null);
    setSavedResult(null);
    clientCaptureId.current = null;
    setState("CAPTURING_PRIMARY");
  };

  // ==========================================
  // RENDER SEGÚN ESTADO DE LA MÁQUINA DE ESTADOS
  // ==========================================

  // 1. CAPTURANDO FOTO PRINCIPAL
  if (state === "CAPTURING_PRIMARY") {
    return (
      <CameraView
        step="primary"
        street={street}
        streetNumber={streetNumber}
        onLocationChange={handleLocationChange}
        onCapture={handlePrimaryCaptured}
      />
    );
  }

  // 2. CAPTURANDO FOTO DE DIFUNTO (OPCIONAL / MÚLTIPLE)
  if (state === "CAPTURING_DETAIL") {
    return (
      <CameraView
        step="detail"
        street={street}
        streetNumber={streetNumber}
        onLocationChange={handleLocationChange}
        onCapture={handlePortraitCaptured}
        onCancel={() => setState("PREVIEW_CAPTURES")}
      />
    );
  }

  // 3. VISTA PREVIA DE FOTOS Y OPCIÓN DE AÑADIR MÁS FOTOS DE DIFUNTOS
  if (state === "PREVIEW_CAPTURES" && primaryPhoto) {
    return (
      <div className="max-w-lg mx-auto bg-white rounded-2xl p-6 shadow-sm border border-slate-200 space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Fotos de la sepultura</h2>
          <p className="text-xs text-slate-500 mt-1">
            Foto general de la sepultura y fotos individuales de los difuntos (puedes sacar una por cada persona que tenga retrato).
          </p>
        </div>

        {errorMessage && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {errorMessage}
          </div>
        )}

        {/* 1. Foto Principal de la Lápida */}
        <div>
          <span className="block text-xs font-semibold text-slate-700 mb-2">
            Foto general de la lápida (obligatoria)
          </span>
          <div className="relative rounded-2xl overflow-hidden border-2 border-slate-200 bg-slate-100 aspect-16/10 flex flex-col items-center justify-center shadow-xs">
            <img
              src={primaryPhoto.previewUrl}
              alt="Foto general de la lápida"
              className="w-full h-full object-cover"
            />
            <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
              Lápida completa
            </span>
            <button
              type="button"
              onClick={() => setCropTarget({ type: "primary" })}
              className="absolute bottom-2 left-2 px-3 py-1.5 rounded-xl bg-black/60 text-white text-xs font-medium backdrop-blur-xs hover:bg-black/80 transition"
            >
              Recortar
            </button>
            <button
              type="button"
              onClick={() => setState("CAPTURING_PRIMARY")}
              className="absolute bottom-2 right-2 px-3 py-1.5 rounded-xl bg-black/60 text-white text-xs font-medium backdrop-blur-xs hover:bg-black/80 transition"
            >
              Repetir foto
            </button>
          </div>
        </div>

        {/* 2. Fotos de los difuntos (retratos múltiples) */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <div>
              <span className="text-xs font-semibold text-slate-900">
                Fotos de los difuntos ({portraitPhotos.length})
              </span>
              <p className="text-[11px] text-slate-500">
                Si la lápida tiene varios difuntos con foto, puedes sacar una de cada uno.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setState("CAPTURING_DETAIL")}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-300 px-3 py-1.5 rounded-xl transition shadow-xs"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
              </svg>
              + Sacar foto de difunto
            </button>
          </div>

          {portraitPhotos.length === 0 ? (
            <div
              onClick={() => setState("CAPTURING_DETAIL")}
              className="cursor-pointer rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/50 p-6 flex flex-col items-center justify-center text-center hover:bg-amber-50 hover:border-amber-400 transition"
            >
              <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mb-2 shadow-xs">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
              <span className="text-xs font-bold text-slate-800">
                + Añadir fotos de los difuntos (opcional)
              </span>
              <span className="text-[11px] text-slate-500 mt-1 max-w-xs">
                Si la sepultura tiene retratos cerámicos o medallas, saca una foto de cada difunto para asignarla después.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {portraitPhotos.map((portrait, idx) => (
                <div
                  key={idx}
                  className="relative rounded-2xl overflow-hidden border-2 border-amber-400 bg-amber-50 aspect-3/4 flex flex-col items-center justify-center shadow-xs"
                >
                  <img
                    src={portrait.previewUrl}
                    alt={`Foto difunto ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-1.5 left-1.5 rounded-full bg-amber-900/80 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                    Foto #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCropTarget({ type: "portrait", index: idx })}
                    className="absolute bottom-10 inset-x-1.5 py-1 rounded-lg bg-black/70 text-white text-[11px] font-medium backdrop-blur-xs hover:bg-black/90 transition text-center"
                  >
                    Recortar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemovePortrait(idx)}
                    className="absolute bottom-1.5 inset-x-1.5 py-1 rounded-lg bg-black/70 text-white text-[11px] font-medium backdrop-blur-xs hover:bg-black/90 transition text-center"
                  >
                    Quitar
                  </button>
                </div>
              ))}

              {/* Botón para añadir una foto más */}
              <button
                type="button"
                onClick={() => setState("CAPTURING_DETAIL")}
                className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50/40 p-3 aspect-3/4 flex flex-col items-center justify-center text-center hover:bg-amber-50 hover:border-amber-400 transition"
              >
                <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mb-1.5 shadow-xs">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
                  </svg>
                </div>
                <span className="text-[11px] font-bold text-slate-800">
                  + Otra foto
                </span>
                <span className="text-[10px] text-slate-500 mt-0.5">
                  de otro difunto
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Resumen de ubicación */}
        <div className="rounded-xl bg-slate-50 p-3 border border-slate-200">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500">Ubicación asignada:</span>
            <span className="font-semibold text-slate-800">
              {street || streetNumber
                ? [street, streetNumber].filter(Boolean).join(", n.º ")
                : "Sin ubicación (editable en la revisión)"}
            </span>
          </div>
        </div>

        {/* Acciones principales */}
        <div className="flex flex-col gap-3 pt-2">
          <button
            type="button"
            onClick={handleProcessImages}
            className="w-full rounded-xl bg-blue-600 py-3.5 text-sm font-bold text-white shadow-md hover:bg-blue-700 active:scale-[0.99] transition flex items-center justify-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
            Procesar lápida con Gemini
          </button>
          <button
            type="button"
            onClick={() => setState("CAPTURING_PRIMARY")}
            className="w-full py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-900 transition"
          >
            Volver a la cámara
          </button>
        </div>
        {cropTarget && (
          <ImageCropEditor
            image={
              cropTarget.type === "primary"
                ? primaryPhoto
                : portraitPhotos[cropTarget.index]
            }
            onApply={handleApplyCrop}
            onCancel={() => setCropTarget(null)}
          />
        )}
      </div>
    );
  }

  // 4. PROCESANDO CON GEMINI
  if (state === "PROCESSING") {
    return (
      <div className="max-w-md mx-auto bg-white rounded-2xl p-10 shadow-sm border border-slate-200 text-center space-y-5">
        <div className="relative mx-auto w-16 h-16">
          <div className="w-16 h-16 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-900">Leyendo la piedra con Gemini...</h3>
          <p className="text-xs text-slate-500 mt-2">
            Identificando personas, nombres de pila, apellidos, fechas grabadas y epitafios.
          </p>
        </div>
        <p className="text-[11px] text-slate-400">
          No se inventarán datos ni se fusionarán personas. La ficha podrá corregirse a mano a continuación.
        </p>
      </div>
    );
  }

  // 5. REVISIÓN Y EDICIÓN DE LA EXTRACCIÓN CON ASIGNACIÓN DE FOTOS
  if (state === "REVIEW_EXTRACTION" && extraction && primaryPhoto) {
    return (
      <ExtractionReview
        extraction={extraction}
        street={street}
        streetNumber={streetNumber}
        primaryPhoto={primaryPhoto}
        portraitPhotos={portraitPhotos}
        onSave={handleSaveRecords}
        onRetake={() => setState("CAPTURING_PRIMARY")}
        isSaving={isSaving}
      />
    );
  }

  // 6. CONFIRMACIÓN Y ÉXITO
  if (state === "SUCCESS" && savedResult) {
    return (
      <div className="max-w-md mx-auto bg-white rounded-2xl p-8 shadow-sm border border-slate-200 text-center space-y-6">
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
          <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
          </svg>
        </div>

        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Lápida registrada con éxito
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            {savedResult.destination === "regnuevo"
              ? `Se han sincronizado ${savedResult.recordsCount} ficha(s), la información de la sepultura y sus fotos con el registro central.`
              : savedResult.destination === "queued"
                ? `La captura y sus fotos están guardadas en SQLite y pendientes de sincronización con regnuevo.`
                : `Se han guardado ${savedResult.recordsCount} ficha(s) en la base de datos local y las fotos en disco.`}
          </p>
        </div>
        {errorMessage && (
          <p role="alert" className="text-sm text-red-700">
            {errorMessage}
          </p>
        )}

        <div className="flex flex-col gap-3 pt-2">
          {savedResult.destination === "regnuevo" ? (
            <button
              type="button"
              onClick={() => window.history.back()}
              className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 transition text-center"
            >
              Volver al mapa
            </button>
          ) : savedResult.destination === "queued" ? (
            <button
              type="button"
              disabled={isRetryingSync}
              onClick={() => {
                void retryPendingSync(savedResult.stoneId).catch((syncError: unknown) => {
                  setErrorMessage(
                    syncError instanceof Error
                      ? syncError.message
                      : "No se pudo sincronizar la captura."
                  );
                });
              }}
              className="w-full rounded-xl bg-amber-700 py-3 text-sm font-semibold text-white shadow-sm hover:bg-amber-800 disabled:opacity-50"
            >
              {isRetryingSync ? "Sincronizando..." : "Reintentar sincronización"}
            </button>
          ) : (
            <Link
              href="/"
              className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 transition text-center"
            >
              Ver listado de fichas
            </Link>
          )}
          {savedResult.destination === "local" && (
            <button
              type="button"
              onClick={resetSession}
              className="w-full rounded-xl border border-slate-300 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Registrar otra lápida
            </button>
          )}
        </div>
      </div>
    );
  }

  return null;
}
