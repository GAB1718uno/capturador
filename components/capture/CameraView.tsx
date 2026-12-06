"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { CaptureGuide } from "./CaptureGuide";

export interface CapturedImage {
  blob: Blob;
  file: File;
  previewUrl: string;
}

interface CameraViewProps {
  step: "primary" | "detail";
  street: string;
  streetNumber: string;
  onLocationChange: (street: string, streetNumber: string) => void;
  onCapture: (captured: CapturedImage) => void;
  onCancel?: () => void;
}

/**
 * Comprueba si el contexto actual es seguro (HTTPS o localhost).
 * En navegadores modernos, navigator.mediaDevices solo está habilitado en contextos seguros.
 */
function isSecureConnection(): boolean {
  if (typeof window === "undefined") return true;
  const isLocal =
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname === "[::1]";
  return Boolean(window.isSecureContext || isLocal || window.location.protocol === "https:");
}

/**
 * Redimensiona y comprime una imagen a un máximo de 1600px en JPEG (85% calidad) en el cliente.
 */
export async function compressImageToMax1600(
  source: HTMLVideoElement | File
): Promise<CapturedImage> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return reject(new Error("No se pudo obtener el contexto 2D del canvas"));
    }

    const drawAndCompress = (imgWidth: number, imgHeight: number, drawFn: () => void) => {
      const maxDim = 1600;
      let targetWidth = imgWidth;
      let targetHeight = imgHeight;

      if (imgWidth > maxDim || imgHeight > maxDim) {
        if (imgWidth > imgHeight) {
          targetHeight = Math.round((imgHeight * maxDim) / imgWidth);
          targetWidth = maxDim;
        } else {
          targetWidth = Math.round((imgWidth * maxDim) / imgHeight);
          targetHeight = maxDim;
        }
      }

      canvas.width = targetWidth;
      canvas.height = targetHeight;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      drawFn();

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            return reject(new Error("Error al generar el Blob de la imagen"));
          }
          const filename = `captura-${Date.now()}.jpg`;
          const file = new File([blob], filename, { type: "image/jpeg" });
          const previewUrl = URL.createObjectURL(blob);
          resolve({ blob, file, previewUrl });
        },
        "image/jpeg",
        0.85
      );
    };

    if (source instanceof HTMLVideoElement) {
      const width = source.videoWidth;
      const height = source.videoHeight;
      if (!width || !height) {
        return reject(new Error("El vídeo no tiene dimensiones válidas aún"));
      }
      drawAndCompress(width, height, () => {
        ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      });
    } else {
      // Archivo seleccionado (móvil o galería)
      const img = new Image();
      const objectUrl = URL.createObjectURL(source);
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        drawAndCompress(img.width, img.height, () => {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        });
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Error al cargar el archivo de imagen"));
      };
      img.src = objectUrl;
    }
  });
}

export function CameraView({
  step,
  street,
  streetNumber,
  onLocationChange,
  onCapture,
  onCancel,
}: CameraViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isCapturing, setIsCapturing] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [isSecure, setIsSecure] = useState(true);

  // Iniciar la cámara con facingMode: 'environment' (cámara trasera móvil)
  const startCamera = useCallback(async (mode: "environment" | "user") => {
    setIsInitializing(true);
    setCameraError(null);

    // Detener stream anterior si existía
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }

    // 1. Comprobar contexto seguro (HTTPS o localhost)
    if (!isSecureConnection()) {
      setIsSecure(false);
      setIsInitializing(false);
      setCameraError(
        "Al conectar por red (IP/servidor) sin HTTPS, los navegadores bloquean el vídeo en vivo. ¡Puedes usar la cámara de tu móvil o galería directamente con el botón inferior!"
      );
      return;
    }

    // 2. Comprobar compatibilidad de la API
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setIsInitializing(false);
      setCameraError("El acceso a la cámara no está soportado en este navegador.");
      return;
    }

    // 3. Temporizador de seguridad: si tarda más de 3.5 segundos, pasar a modo manual sin bloquear la pantalla
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      setIsInitializing(false);
      setCameraError(
        "La cámara tardó demasiado en responder o está en uso. Puedes hacer la foto con la cámara del móvil o seleccionarla de la galería."
      );
    }, 3500);

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });

      clearTimeout(timeoutId);

      if (timedOut) {
        mediaStream.getTracks().forEach((t) => t.stop());
        return;
      }

      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        videoRef.current.play().catch(() => {});
      }
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      console.warn("No se pudo iniciar la cámara web:", err);
      const message =
        err instanceof Error
          ? err.name === "NotAllowedError" || err.name === "PermissionDeniedError"
            ? "Permiso de cámara denegado. Puedes usar la cámara del móvil o la galería."
            : err.message
          : "Cámara no disponible.";
      setCameraError(message);
    } finally {
      setIsInitializing(false);
    }
  }, [stream]);

  useEffect(() => {
    startCamera(facingMode);

    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [facingMode]);

  // Capturar foto: si hay stream de vídeo activo captura del frame; si no, abre el input de cámara/archivo
  const handleShutterClick = async () => {
    if (isCapturing) return;

    if (!stream || !videoRef.current || cameraError) {
      // Si no hay stream de vídeo, abrir el input de cámara móvil / galería
      fileInputRef.current?.click();
      return;
    }

    try {
      setIsCapturing(true);
      const result = await compressImageToMax1600(videoRef.current);
      onCapture(result);
    } catch (err) {
      console.error("Error al capturar la imagen:", err);
      // Fallback inmediato a selector de archivo
      fileInputRef.current?.click();
    } finally {
      setIsCapturing(false);
    }
  };

  // Manejar archivo subido mediante input file fallback
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsCapturing(true);
      const result = await compressImageToMax1600(file);
      onCapture(result);
    } catch (err) {
      console.error("Error al procesar el archivo seleccionado:", err);
      alert("No se pudo procesar el archivo seleccionado.");
    } finally {
      setIsCapturing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  // Alternar entre cámara trasera y delantera
  const toggleFacingMode = () => {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  };

  return (
    <div className="flex flex-col h-[calc(100vh-5rem)] max-w-lg mx-auto bg-slate-900 text-white rounded-2xl overflow-hidden shadow-2xl relative">
      {/* 1. SECCIÓN SUPERIOR: Campos de calle y número (pertenecen a la piedra) */}
      <div className="bg-slate-900/95 border-b border-slate-800 p-3 z-30 backdrop-blur-md">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold tracking-wider uppercase text-slate-400">
            Ubicación de la sepultura
          </span>
          {onCancel && (
            <button
              onClick={onCancel}
              type="button"
              className="text-xs text-slate-400 hover:text-white px-2 py-0.5 rounded-md"
            >
              Cancelar
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label htmlFor="camera-street" className="sr-only">
              Calle o cuartel
            </label>
            <input
              id="camera-street"
              type="text"
              value={street}
              onChange={(e) => onLocationChange(e.target.value, streetNumber)}
              placeholder="Calle o cuartel (ej. San Pedro)"
              className="w-full rounded-lg bg-slate-800/90 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label htmlFor="camera-number" className="sr-only">
              Número
            </label>
            <input
              id="camera-number"
              type="text"
              value={streetNumber}
              onChange={(e) => onLocationChange(street, e.target.value)}
              placeholder="N.º sepultura"
              className="w-full rounded-lg bg-slate-800/90 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        <p className="text-[10px] text-slate-400 mt-1">
          La ubicación es de la piedra. Puede dejarse vacía si aún no se conoce.
        </p>
      </div>

      {/* 2. ÁREA DE VISOR DE CÁMARA */}
      <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden">
        {/* Input file nativo para cámara móvil o archivo */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />

        {cameraError ? (
          /* Vista amigable si no hay cámara en vivo (ej. HTTP por IP, sin permisos o navegador móvil) */
          <div className="flex flex-col items-center justify-center p-6 text-center max-w-sm z-10">
            <div className="w-16 h-16 rounded-full bg-blue-600/20 text-blue-400 flex items-center justify-center mb-4">
              <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
            </div>

            <h3 className="text-base font-bold text-white mb-1.5">
              Hacer foto con la cámara del móvil
            </h3>

            <p className="text-xs text-slate-300 leading-relaxed mb-6">
              {cameraError}
            </p>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-blue-600 px-6 py-4 text-sm font-bold text-white shadow-lg hover:bg-blue-500 active:scale-[0.98] transition-all"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                />
              </svg>
              Abrir Cámara o Galería
            </button>
          </div>
        ) : (
          /* Stream de Vídeo en directo si la cámara está activa */
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover"
            />
            {/* Guía visual sobrepuesta */}
            <CaptureGuide step={step} />

            {isInitializing && (
              <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-6 text-center z-20">
                <div className="w-10 h-10 border-3 border-blue-500 border-t-transparent rounded-full animate-spin mb-4" />
                <span className="text-sm font-medium text-slate-200 mb-2">
                  Iniciando cámara trasera...
                </span>
                <p className="text-xs text-slate-400 mb-5 max-w-xs">
                  Si no se abre en unos segundos, puedes hacer la foto directamente desde tu móvil.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsInitializing(false);
                    fileInputRef.current?.click();
                  }}
                  className="rounded-xl bg-slate-800 border border-slate-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-700 transition"
                >
                  Abrir cámara de móvil / archivo
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* 3. BARRA DE ACCIÓN INFERIOR: Disparador, archivo y cambio de cámara */}
      <div className="bg-slate-900 border-t border-slate-800 px-6 py-4 z-30">
        <div className="flex items-center justify-between max-w-xs mx-auto">
          {/* Botón de acceso a archivo / galería */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Abrir cámara del móvil o galería"
            className="p-3 rounded-full bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
          </button>

          {/* Botón de disparo central (siempre funcional: si hay cámara dispara el frame; si no, abre la cámara nativa del móvil) */}
          <button
            type="button"
            disabled={isCapturing}
            onClick={handleShutterClick}
            aria-label="Tomar foto"
            className="w-18 h-18 rounded-full border-4 border-white flex items-center justify-center p-1 bg-white/20 hover:bg-white/30 active:scale-95 transition disabled:opacity-40 shadow-xl cursor-pointer"
          >
            <div className="w-full h-full rounded-full bg-white transition-transform duration-75 active:scale-90 flex items-center justify-center text-slate-900">
              {isCapturing ? (
                <div className="w-6 h-6 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
              ) : !stream || cameraError ? (
                <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"
                  />
                </svg>
              ) : null}
            </div>
          </button>

          {/* Botón de alternar cámara frontal / trasera (solo si hay stream activo) */}
          <button
            type="button"
            disabled={!stream || !!cameraError}
            onClick={toggleFacingMode}
            title="Cambiar cámara"
            className="p-3 rounded-full bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700 transition disabled:opacity-20"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
