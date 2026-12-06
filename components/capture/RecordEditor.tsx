"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CapturedImage,
  compressImageToMax1600,
} from "./CameraView";
import { ImageCropEditor } from "./ImageCropEditor";

interface EditableRecord {
  id: number;
  givenName: string | null;
  surnames: string | null;
  birthDate: string | null;
  birthDateIso: string | null;
  deathDate: string | null;
  deathDateIso: string | null;
  age: string | null;
  ageYears: number | null;
  epitaph: string | null;
}

interface EditableStone {
  street: string | null;
  streetNumber: string | null;
  sharedEpitaph: string | null;
  rawInscription: string | null;
  uncertainties: string[] | null;
}

interface RecordEditorProps {
  record: EditableRecord;
  stone: EditableStone;
  portraitPhotoUrl: string | null;
  primaryPhotoUrl: string | null;
}

type RecordFields = Record<Exclude<keyof EditableRecord, "id" | "ageYears">, string> & {
  ageYears: string;
};
type StoneFields = Record<Exclude<keyof EditableStone, "uncertainties">, string> & {
  uncertainties: string[];
};
type PhotoTarget = "portrait" | "primary";

const inputClass =
  "w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500";

function nullableText(value: string) {
  return value.trim() || null;
}

export function RecordEditor({
  record,
  stone,
  portraitPhotoUrl,
  primaryPhotoUrl,
}: RecordEditorProps) {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPreparingPhoto, setIsPreparingPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [removePortrait, setRemovePortrait] = useState(false);
  const [recordFields, setRecordFields] = useState<RecordFields>({
    givenName: record.givenName ?? "",
    surnames: record.surnames ?? "",
    birthDate: record.birthDate ?? "",
    birthDateIso: record.birthDateIso ?? "",
    deathDate: record.deathDate ?? "",
    deathDateIso: record.deathDateIso ?? "",
    age: record.age ?? "",
    ageYears: record.ageYears?.toString() ?? "",
    epitaph: record.epitaph ?? "",
  });
  const [stoneFields, setStoneFields] = useState<StoneFields>({
    street: stone.street ?? "",
    streetNumber: stone.streetNumber ?? "",
    sharedEpitaph: stone.sharedEpitaph ?? "",
    rawInscription: stone.rawInscription ?? "",
    uncertainties: stone.uncertainties ?? [],
  });
  const [portraitUpload, setPortraitUpload] = useState<CapturedImage | null>(null);
  const [primaryUpload, setPrimaryUpload] = useState<CapturedImage | null>(null);
  const [cropTarget, setCropTarget] = useState<PhotoTarget | null>(null);
  const [cropSource, setCropSource] = useState<CapturedImage | null>(null);

  const resetFields = () => {
    setRecordFields({
      givenName: record.givenName ?? "",
      surnames: record.surnames ?? "",
      birthDate: record.birthDate ?? "",
      birthDateIso: record.birthDateIso ?? "",
      deathDate: record.deathDate ?? "",
      deathDateIso: record.deathDateIso ?? "",
      age: record.age ?? "",
      ageYears: record.ageYears?.toString() ?? "",
      epitaph: record.epitaph ?? "",
    });
    setStoneFields({
      street: stone.street ?? "",
      streetNumber: stone.streetNumber ?? "",
      sharedEpitaph: stone.sharedEpitaph ?? "",
      rawInscription: stone.rawInscription ?? "",
      uncertainties: stone.uncertainties ?? [],
    });
  };

  const beginEditing = () => {
    resetFields();
    setError(null);
    setSaved(false);
    setRemovePortrait(false);
    setIsEditing(true);
  };

  const clearPendingPhotos = () => {
    if (portraitUpload) URL.revokeObjectURL(portraitUpload.previewUrl);
    if (primaryUpload) URL.revokeObjectURL(primaryUpload.previewUrl);
    if (cropSource && cropSource !== portraitUpload && cropSource !== primaryUpload) {
      URL.revokeObjectURL(cropSource.previewUrl);
    }
    setPortraitUpload(null);
    setPrimaryUpload(null);
    setCropSource(null);
    setCropTarget(null);
  };

  const cancelEditing = () => {
    clearPendingPhotos();
    setError(null);
    setIsEditing(false);
  };

  const updateRecord = (field: keyof RecordFields, value: string) => {
    setRecordFields((current) => ({ ...current, [field]: value }));
  };

  const updateStone = (field: Exclude<keyof StoneFields, "uncertainties">, value: string) => {
    setStoneFields((current) => ({ ...current, [field]: value }));
  };

  const selectPhoto = async (
    event: React.ChangeEvent<HTMLInputElement>,
    target: PhotoTarget
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setIsPreparingPhoto(true);
    setError(null);
    try {
      const prepared = await compressImageToMax1600(file);
      if (target === "portrait") {
        if (portraitUpload) URL.revokeObjectURL(portraitUpload.previewUrl);
        setPortraitUpload(prepared);
        setRemovePortrait(false);
      } else {
        if (primaryUpload) URL.revokeObjectURL(primaryUpload.previewUrl);
        setPrimaryUpload(prepared);
      }
    } catch (photoError) {
      setError(
        photoError instanceof Error
          ? photoError.message
          : "No se pudo preparar la fotografía."
      );
    } finally {
      setIsPreparingPhoto(false);
    }
  };

  const beginCrop = async (target: PhotoTarget) => {
    const pending = target === "portrait" ? portraitUpload : primaryUpload;
    const photoUrl = target === "portrait" ? portraitPhotoUrl : primaryPhotoUrl;
    setError(null);

    try {
      let source = pending;
      if (!source && photoUrl) {
        const response = await fetch(photoUrl);
        if (!response.ok) {
          throw new Error("No se pudo cargar la fotografía guardada.");
        }
        const blob = await response.blob();
        const sourceFile = new File([blob], "fotografia.jpg", {
          type: blob.type || "image/jpeg",
        });
        source = await compressImageToMax1600(sourceFile);
      }
      if (!source) return;

      setCropSource(source);
      setCropTarget(target);
    } catch (photoError) {
      setError(
        photoError instanceof Error
          ? photoError.message
          : "No se pudo abrir la fotografía para recortarla."
      );
    }
  };

  const applyCrop = (cropped: CapturedImage) => {
    if (cropTarget === "portrait") {
      if (portraitUpload && portraitUpload !== cropSource) {
        URL.revokeObjectURL(portraitUpload.previewUrl);
      }
      setPortraitUpload(cropped);
    } else if (cropTarget === "primary") {
      if (primaryUpload && primaryUpload !== cropSource) {
        URL.revokeObjectURL(primaryUpload.previewUrl);
      }
      setPrimaryUpload(cropped);
    }
    setCropSource(null);
    setCropTarget(null);
    setRemovePortrait(false);
  };

  const cancelCrop = () => {
    const pending = cropTarget === "portrait" ? portraitUpload : primaryUpload;
    if (cropSource && cropSource !== pending) {
      URL.revokeObjectURL(cropSource.previewUrl);
    }
    setCropSource(null);
    setCropTarget(null);
  };

  const saveChanges = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving) return;

    if (!recordFields.givenName.trim() && !recordFields.surnames.trim()) {
      setError("La ficha debe tener al menos nombre o apellidos.");
      return;
    }

    const ageYears =
      recordFields.ageYears.trim() === "" ? null : Number(recordFields.ageYears);
    if (ageYears !== null && (!Number.isInteger(ageYears) || ageYears < 0)) {
      setError("La edad en años debe ser un entero válido.");
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.set(
        "record",
        JSON.stringify({
          givenName: nullableText(recordFields.givenName),
          surnames: nullableText(recordFields.surnames),
          birthDate: nullableText(recordFields.birthDate),
          birthDateIso: nullableText(recordFields.birthDateIso),
          deathDate: nullableText(recordFields.deathDate),
          deathDateIso: nullableText(recordFields.deathDateIso),
          age: nullableText(recordFields.age),
          ageYears,
          epitaph: nullableText(recordFields.epitaph),
        })
      );
      formData.set(
        "stone",
        JSON.stringify({
          street: nullableText(stoneFields.street),
          streetNumber: nullableText(stoneFields.streetNumber),
          sharedEpitaph: nullableText(stoneFields.sharedEpitaph),
          rawInscription: nullableText(stoneFields.rawInscription),
          uncertainties: stoneFields.uncertainties,
        })
      );
      formData.set("removePortrait", String(removePortrait));
      if (portraitUpload) formData.set("portraitPhoto", portraitUpload.file);
      if (primaryUpload) formData.set("primaryPhoto", primaryUpload.file);

      const response = await fetch(`/api/records/${record.id}`, {
        method: "PATCH",
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "No se pudieron guardar los cambios.");
      }

      clearPendingPhotos();
      setIsEditing(false);
      setSaved(true);
      router.refresh();
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "No se pudieron guardar los cambios."
      );
    } finally {
      setIsSaving(false);
    }
  };

  const portraitPreview = portraitUpload?.previewUrl ?? portraitPhotoUrl;
  const primaryPreview = primaryUpload?.previewUrl ?? primaryPhotoUrl;

  return (
    <div className="flex items-center gap-3">
      {saved && <span className="text-xs font-medium text-emerald-700">Cambios guardados</span>}
      {!isEditing && (
        <button
          type="button"
          onClick={beginEditing}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Editar ficha
        </button>
      )}

      {isEditing && (
        <div className="fixed inset-0 z-40 overflow-y-auto bg-black/60 p-3 sm:p-6">
          <form
            onSubmit={saveChanges}
            className="mx-auto my-2 max-w-3xl space-y-5 rounded-2xl bg-white p-5 shadow-2xl sm:my-6 sm:p-7"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Editar ficha #{record.id}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Los datos de la lápida son compartidos por todas las fichas asociadas.
                </p>
              </div>
              <button
                type="button"
                onClick={cancelEditing}
                disabled={isSaving || isPreparingPhoto}
                aria-label="Cerrar editor"
                className="rounded-lg px-2 py-1 text-lg text-slate-500 hover:bg-slate-100"
              >
                ×
              </button>
            </div>

            <section className="space-y-3 rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-bold text-slate-900">Datos de la persona</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-medium text-slate-700">
                  Nombre de pila
                  <input className={`${inputClass} mt-1`} value={recordFields.givenName} onChange={(e) => updateRecord("givenName", e.target.value)} />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  Apellidos
                  <input className={`${inputClass} mt-1`} value={recordFields.surnames} onChange={(e) => updateRecord("surnames", e.target.value)} />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  Fecha de nacimiento grabada
                  <input className={`${inputClass} mt-1`} value={recordFields.birthDate} onChange={(e) => updateRecord("birthDate", e.target.value)} />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  Fecha de nacimiento exacta
                  <input type="date" className={`${inputClass} mt-1`} value={recordFields.birthDateIso} onChange={(e) => updateRecord("birthDateIso", e.target.value)} />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  Fecha de defunción grabada
                  <input className={`${inputClass} mt-1`} value={recordFields.deathDate} onChange={(e) => updateRecord("deathDate", e.target.value)} />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  Fecha de defunción exacta
                  <input type="date" className={`${inputClass} mt-1`} value={recordFields.deathDateIso} onChange={(e) => updateRecord("deathDateIso", e.target.value)} />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  Edad grabada
                  <input className={`${inputClass} mt-1`} value={recordFields.age} onChange={(e) => updateRecord("age", e.target.value)} />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  Edad en años
                  <input type="number" min="0" step="1" className={`${inputClass} mt-1`} value={recordFields.ageYears} onChange={(e) => updateRecord("ageYears", e.target.value)} />
                </label>
                <label className="text-xs font-medium text-slate-700 sm:col-span-2">
                  Epitafio personal
                  <textarea rows={2} className={`${inputClass} mt-1`} value={recordFields.epitaph} onChange={(e) => updateRecord("epitaph", e.target.value)} />
                </label>
              </div>
            </section>

            <section className="space-y-3 rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-bold text-slate-900">Datos compartidos de la lápida</h3>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-medium text-slate-700 sm:col-span-2">
                  Calle / cuartel
                  <input className={`${inputClass} mt-1`} value={stoneFields.street} onChange={(e) => updateStone("street", e.target.value)} />
                </label>
                <label className="text-xs font-medium text-slate-700">
                  Número
                  <input className={`${inputClass} mt-1`} value={stoneFields.streetNumber} onChange={(e) => updateStone("streetNumber", e.target.value)} />
                </label>
                <label className="text-xs font-medium text-slate-700 sm:col-span-3">
                  Epitafio o dedicatoria común
                  <textarea rows={2} className={`${inputClass} mt-1`} value={stoneFields.sharedEpitaph} onChange={(e) => updateStone("sharedEpitaph", e.target.value)} />
                </label>
                <label className="text-xs font-medium text-slate-700 sm:col-span-3">
                  Transcripción literal
                  <textarea rows={4} className={`${inputClass} mt-1`} value={stoneFields.rawInscription} onChange={(e) => updateStone("rawInscription", e.target.value)} />
                </label>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700">Dudas de lectura</span>
                  <button type="button" onClick={() => setStoneFields((current) => ({ ...current, uncertainties: [...current.uncertainties, ""] }))} className="text-xs font-semibold text-blue-700 hover:underline">
                    + Añadir duda
                  </button>
                </div>
                {stoneFields.uncertainties.map((item, index) => (
                  <div key={index} className="flex gap-2">
                    <textarea rows={2} aria-label={`Duda de lectura ${index + 1}`} className={inputClass} value={item} onChange={(e) => setStoneFields((current) => ({ ...current, uncertainties: current.uncertainties.map((value, i) => i === index ? e.target.value : value) }))} />
                    <button type="button" onClick={() => setStoneFields((current) => ({ ...current, uncertainties: current.uncertainties.filter((_, i) => i !== index) }))} className="shrink-0 rounded-lg px-2 text-xs text-red-600 hover:bg-red-50">
                      Eliminar
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-3 rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-bold text-slate-900">Fotografías</h3>
              <p className="text-xs text-slate-500">
                Puedes sustituir una imagen o recortar la actual. Las imágenes nuevas se ajustan a un máximo de 1600 px.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-slate-700">Retrato de la persona</span>
                  {portraitPreview ? (
                    <img src={portraitPreview} alt="Retrato" className="h-40 w-full rounded-lg bg-slate-100 object-contain" />
                  ) : (
                    <p className="rounded-lg bg-slate-50 p-4 text-xs text-slate-500">Sin retrato asignado</p>
                  )}
                  <input type="file" accept="image/*" onChange={(e) => void selectPhoto(e, "portrait")} className="block w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold" />
                  <button type="button" disabled={isPreparingPhoto || (!portraitUpload && !portraitPhotoUrl)} onClick={() => void beginCrop("portrait")} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40">
                    Recortar retrato
                  </button>
                  {portraitPhotoUrl && !portraitUpload && (
                    <label className="flex items-center gap-2 text-xs text-slate-600">
                      <input type="checkbox" checked={removePortrait} onChange={(e) => setRemovePortrait(e.target.checked)} />
                      Quitar el retrato de esta ficha
                    </label>
                  )}
                </div>
                <div className="space-y-2">
                  <span className="block text-xs font-medium text-slate-700">Foto general de la lápida</span>
                  {primaryPreview ? (
                    <img src={primaryPreview} alt="Lápida" className="h-40 w-full rounded-lg bg-slate-100 object-contain" />
                  ) : (
                    <p className="rounded-lg bg-slate-50 p-4 text-xs text-slate-500">Sin foto general</p>
                  )}
                  <input type="file" accept="image/*" onChange={(e) => void selectPhoto(e, "primary")} className="block w-full text-xs text-slate-600 file:mr-2 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-xs file:font-semibold" />
                  <button type="button" disabled={isPreparingPhoto || (!primaryUpload && !primaryPhotoUrl)} onClick={() => void beginCrop("primary")} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-40">
                    Recortar foto general
                  </button>
                </div>
              </div>
            </section>

            {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

            {isPreparingPhoto && <p className="text-xs text-slate-500">Preparando fotografía...</p>}

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button type="button" onClick={cancelEditing} disabled={isSaving || isPreparingPhoto} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 disabled:opacity-50">
                Cancelar
              </button>
              <button type="submit" disabled={isSaving || isPreparingPhoto} className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                {isSaving ? "Guardando..." : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      )}

      {cropTarget && cropSource && (
        <ImageCropEditor image={cropSource} onApply={applyCrop} onCancel={cancelCrop} />
      )}
    </div>
  );
}
