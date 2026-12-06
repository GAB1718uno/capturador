"use client";

import React, { useState } from "react";
import { GravestoneExtraction, PersonExtraction } from "@/lib/processing/types";
import { CapturedImage } from "./CameraView";
import { PersonWithPhotoAssignment } from "@/app/api/records/route";

interface ExtractionReviewProps {
  extraction: GravestoneExtraction;
  street: string;
  streetNumber: string;
  primaryPhoto: CapturedImage;
  portraitPhotos: CapturedImage[];
  onSave: (finalData: {
    street: string;
    streetNumber: string;
    sharedEpitaph: string | null;
    rawInscription: string | null;
    uncertainties: string[];
    people: PersonWithPhotoAssignment[];
  }) => void;
  onRetake: () => void;
  isSaving: boolean;
}

export function ExtractionReview({
  extraction,
  street: initialStreet,
  streetNumber: initialStreetNumber,
  primaryPhoto,
  portraitPhotos,
  onSave,
  onRetake,
  isSaving,
}: ExtractionReviewProps) {
  const [street, setStreet] = useState(initialStreet);
  const [streetNumber, setStreetNumber] = useState(initialStreetNumber);
  const [sharedEpitaph, setSharedEpitaph] = useState(extraction.sharedEpitaph ?? "");
  const [rawInscription, setRawInscription] = useState(extraction.rawInscription ?? "");
  const [uncertainties, setUncertainties] = useState<string[]>(extraction.uncertainties ?? []);

  // Inicializar personas asignando por defecto las fotos capturadas en orden si existen
  const [people, setPeople] = useState<PersonWithPhotoAssignment[]>(() => {
    const rawList =
      extraction.people.length > 0
        ? extraction.people
        : [
            {
              givenName: "",
              surnames: "",
              birthDate: null,
              birthDateIso: null,
              deathDate: null,
              deathDateIso: null,
              age: null,
              ageYears: null,
              epitaph: null,
            },
          ];

    return rawList.map((p, idx) => ({
      ...p,
      // Si hay una foto para este índice, preasignarla
      photoIndex: idx < portraitPhotos.length ? idx : null,
    }));
  });

  const [validationError, setValidationError] = useState<string | null>(null);

  // Actualizar un campo de una persona específica
  const updatePerson = (
    index: number,
    field: keyof PersonWithPhotoAssignment,
    value: string | number | null
  ) => {
    setPeople((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        [field]: value === "" ? null : value,
      };
      return updated;
    });
    setValidationError(null);
  };

  // Asignar o desasignar una foto de difunto a una persona
  const setPersonPhoto = (personIndex: number, photoIndex: number | null) => {
    setPeople((prev) => {
      const updated = [...prev];
      updated[personIndex] = {
        ...updated[personIndex],
        photoIndex,
      };
      return updated;
    });
  };

  // Añadir una persona adicional manualmente
  const addPerson = () => {
    setPeople((prev) => [
      ...prev,
      {
        givenName: "",
        surnames: "",
        birthDate: null,
        birthDateIso: null,
        deathDate: null,
        deathDateIso: null,
        age: null,
        ageYears: null,
        epitaph: null,
        photoIndex: null,
      },
    ]);
  };

  // Eliminar una persona
  const removePerson = (index: number) => {
    if (people.length <= 1) {
      alert("Debe haber al menos una ficha para guardar.");
      return;
    }
    setPeople((prev) => prev.filter((_, i) => i !== index));
  };

  // Eliminar una incertidumbre una vez subsanada
  const dismissUncertainty = (index: number) => {
    setUncertainties((prev) => prev.filter((_, i) => i !== index));
  };

  const updateUncertainty = (index: number, value: string) => {
    setUncertainties((prev) => prev.map((item, i) => (i === index ? value : item)));
  };

  // Manejar el guardado validando solo nombre o apellidos
  const handleConfirmSave = () => {
    // Validar: cada persona debe tener nombre o apellidos
    const invalidPersonIndex = people.findIndex(
      (p) => (!p.givenName || !p.givenName.trim()) && (!p.surnames || !p.surnames.trim())
    );

    if (invalidPersonIndex !== -1) {
      setValidationError(
        `La ficha ${invalidPersonIndex + 1} debe tener al menos nombre o apellidos para poder guardarse.`
      );
      return;
    }

    onSave({
      street: street.trim(),
      streetNumber: streetNumber.trim(),
      sharedEpitaph: sharedEpitaph.trim() || null,
      rawInscription: rawInscription.trim() || null,
      uncertainties: uncertainties.map((item) => item.trim()).filter(Boolean),
      people,
    });
  };

  return (
    <div className="max-w-xl mx-auto space-y-6 pb-16">
      {/* 1. ENCABEZADO Y FOTOS ADJUNTAS */}
      <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Revisión de la sepultura</h2>
            <p className="text-xs text-slate-500">
              Edita los datos y asigna las fotos. Los cambios se guardarán al confirmar.
            </p>
          </div>
          <button
            type="button"
            onClick={onRetake}
            className="text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg transition"
          >
            Repetir captura
          </button>
        </div>

        {/* Miniaturas de todas las fotos tomadas */}
        <div className="space-y-2">
          <span className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider block">
            Fotos capturadas en esta sesión:
          </span>
          <div className="flex gap-2.5 overflow-x-auto py-1">
            {/* Foto principal */}
            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 w-24 h-24 shrink-0 shadow-xs">
              <img
                src={primaryPhoto.previewUrl}
                alt="Foto general de la lápida"
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[9px] font-medium text-white">
                Lápida
              </span>
            </div>

            {/* Fotos de difuntos */}
            {portraitPhotos.map((portrait, idx) => (
              <div
                key={idx}
                className="relative rounded-xl overflow-hidden border-2 border-amber-400 bg-amber-50 w-24 h-24 shrink-0 shadow-xs"
              >
                <img
                  src={portrait.previewUrl}
                  alt={`Difunto ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-1 left-1 rounded bg-amber-900/80 px-1.5 py-0.5 text-[9px] font-bold text-white">
                  Foto #{idx + 1}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 2. DUDAS DE LECTURA (UNCERTAINTIES) */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
        <div className="flex items-center justify-between gap-3 mb-2">
          <div>
            <h3 className="text-sm font-semibold text-amber-900">
              Dudas de lectura
            </h3>
            <p className="text-xs text-amber-800 mt-1">
              Edita o elimina las dudas reales de lectura; puedes añadir una si hace falta.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setUncertainties((prev) => [...prev, ""])}
            className="shrink-0 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            + Añadir duda
          </button>
        </div>
        {uncertainties.length === 0 ? (
          <p className="text-xs text-amber-800">No hay dudas anotadas.</p>
        ) : (
          <ul className="space-y-2">
            {uncertainties.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <textarea
                  rows={2}
                  value={item}
                  onChange={(event) => updateUncertainty(idx, event.target.value)}
                  aria-label={`Duda de lectura ${idx + 1}`}
                  className="w-full rounded-lg border border-amber-200 bg-white p-2 text-xs text-amber-950 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
                <button
                  type="button"
                  onClick={() => dismissUncertainty(idx)}
                  className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                  aria-label={`Eliminar duda de lectura ${idx + 1}`}
                >
                  Eliminar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* 3. UBICACIÓN DE LA SEPULTURA (Común a toda la piedra) */}
      <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Ubicación de la sepultura</h3>
          <p className="text-xs text-slate-500">
            Pertenece a la piedra: si hay varios fallecidos, todos comparten esta calle y número.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Calle / Cuartel
            </label>
            <input
              type="text"
              value={street}
              onChange={(e) => setStreet(e.target.value)}
              placeholder="Ej. Calle de la Paz"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Número
            </label>
            <input
              type="text"
              value={streetNumber}
              onChange={(e) => setStreetNumber(e.target.value)}
              placeholder="N.º sepultura"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>
      </div>

      {/* 4. EPITAFIO COMPARTIDO DE LA PIEDRA */}
      <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200 space-y-2">
        <div className="flex items-center justify-between">
          <label className="block text-sm font-semibold text-slate-900">
            Epitafio o dedicatoria común de la piedra
          </label>
          <span className="text-[11px] text-slate-400">Opcional</span>
        </div>
        <p className="text-xs text-slate-500">
          Verso, plegaria o frase general de toda la lápida (no se duplica en cada persona).
        </p>
        <textarea
          rows={2}
          value={sharedEpitaph}
          onChange={(e) => setSharedEpitaph(e.target.value)}
          placeholder="Ej. Tus hijos y nietos no te olvidan / R.I.P."
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      {/* 5. TARJETAS POR PERSONA CON SELECTOR DE FOTO DEL DIFUNTO */}
      <div className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Personas fallecidas ({people.length})
            </h3>
            <p className="text-xs text-slate-500">
              Asigna a cada persona la foto que le corresponda.
            </p>
          </div>
          <button
            type="button"
            onClick={addPerson}
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-xl transition"
          >
            + Añadir persona
          </button>
        </div>

        {validationError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {validationError}
          </div>
        )}

        {people.map((person, index) => {
          const assignedPhoto =
            typeof person.photoIndex === "number" && person.photoIndex >= 0 && person.photoIndex < portraitPhotos.length
              ? portraitPhotos[person.photoIndex]
              : null;

          return (
            <div
              key={index}
              className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200 space-y-4 relative"
            >
              {/* Cabecera de la tarjeta */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div className="flex items-center gap-2">
                  <span className="flex items-center justify-center w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold">
                    {index + 1}
                  </span>
                  <span className="text-sm font-bold text-slate-800">
                    {person.surnames || person.givenName
                      ? [person.surnames, person.givenName].filter(Boolean).join(", ")
                      : `Fallecido #${index + 1}`}
                  </span>
                </div>
                {people.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removePerson(index)}
                    className="text-xs text-red-500 hover:text-red-700 px-2 py-1 rounded"
                  >
                    Eliminar
                  </button>
                )}
              </div>

              {/* ASIGNACIÓN DE FOTO DEL DIFUNTO PARA ESTA PERSONA */}
              {portraitPhotos.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      Foto asignada a este fallecido:
                    </span>
                    {assignedPhoto && (
                      <button
                        type="button"
                        onClick={() => setPersonPhoto(index, null)}
                        className="text-[11px] text-red-600 hover:underline"
                      >
                        Quitar foto
                      </button>
                    )}
                  </div>

                  {/* Previsualización y selector de fotos */}
                  <div className="flex items-center gap-3">
                    {assignedPhoto ? (
                      <div className="flex items-center gap-2.5 bg-white p-1.5 rounded-xl border border-amber-300 shadow-xs">
                        <div className="w-12 h-12 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                          <img
                            src={assignedPhoto.previewUrl}
                            alt="Foto asignada"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <span className="text-xs font-bold text-amber-900 pr-2">
                          Foto #{person.photoIndex! + 1} asignada
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500 italic">
                        Sin foto asignada
                      </span>
                    )}
                  </div>

                  {/* Opciones de fotos disponibles para elegir */}
                  <div>
                    <span className="block text-[10px] font-semibold uppercase text-slate-400 mb-1.5">
                      Seleccionar foto para esta ficha:
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPersonPhoto(index, null)}
                        className={`text-xs px-2.5 py-1.5 rounded-lg border font-medium transition ${
                          person.photoIndex === null
                            ? "bg-slate-800 text-white border-slate-800"
                            : "bg-white text-slate-600 border-slate-300 hover:bg-slate-100"
                        }`}
                      >
                        Sin foto
                      </button>
                      {portraitPhotos.map((p, pIdx) => (
                        <button
                          key={pIdx}
                          type="button"
                          onClick={() => setPersonPhoto(index, pIdx)}
                          className={`flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border font-medium transition ${
                            person.photoIndex === pIdx
                              ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                              : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                          }`}
                        >
                          <img
                            src={p.previewUrl}
                            alt={`Foto ${pIdx + 1}`}
                            className="w-5 h-5 rounded object-cover shrink-0"
                          />
                          <span>Foto #{pIdx + 1}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Nombre y apellidos */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nombre de pila <span className="text-slate-400 font-normal">(o apellidos si solo hay uno)</span>
                  </label>
                  <input
                    type="text"
                    value={person.givenName ?? ""}
                    onChange={(e) => updatePerson(index, "givenName", e.target.value)}
                    placeholder="Ej. María"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Apellidos <span className="text-slate-400 font-normal">(en el orden grabado)</span>
                  </label>
                  <input
                    type="text"
                    value={person.surnames ?? ""}
                    onChange={(e) => updatePerson(index, "surnames", e.target.value)}
                    placeholder="Ej. Gómez Pérez"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Fechas de nacimiento y defunción */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Fecha de nacimiento <span className="text-slate-400 font-normal">(grabada)</span>
                  </label>
                  <input
                    type="text"
                    value={person.birthDate ?? ""}
                    onChange={(e) => updatePerson(index, "birthDate", e.target.value)}
                    placeholder="Ej. 12-X-1930 / 1930"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <label className="block mt-2 text-[11px] text-slate-500">
                    Fecha exacta (si es unívoca)
                    <input
                      type="date"
                      value={person.birthDateIso ?? ""}
                      onChange={(e) => updatePerson(index, "birthDateIso", e.target.value || null)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Fecha de defunción <span className="text-slate-400 font-normal">(grabada)</span>
                  </label>
                  <input
                    type="text"
                    value={person.deathDate ?? ""}
                    onChange={(e) => updatePerson(index, "deathDate", e.target.value)}
                    placeholder="Ej. 5 de mayo de 2012"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <label className="block mt-2 text-[11px] text-slate-500">
                    Fecha exacta (si es unívoca)
                    <input
                      type="date"
                      value={person.deathDateIso ?? ""}
                      onChange={(e) => updatePerson(index, "deathDateIso", e.target.value || null)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </label>
                </div>
              </div>

              {/* Edad y fórmula de edad */}
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Edad <span className="text-slate-400 font-normal">(grabada o calculada)</span>
                  </label>
                  <input
                    type="text"
                    value={person.age ?? ""}
                    onChange={(e) => updatePerson(index, "age", e.target.value)}
                    placeholder="Ej. 72 años"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Años <span className="text-slate-400 font-normal">(número)</span>
                  </label>
                  <input
                    type="number"
                    value={person.ageYears ?? ""}
                    onChange={(e) => {
                      const val = e.target.value ? parseInt(e.target.value, 10) : null;
                      updatePerson(index, "ageYears", val);
                    }}
                    placeholder="72"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Epitafio personal exclusivo */}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Epitafio personal <span className="text-slate-400 font-normal">(solo si es exclusivo de esta persona)</span>
                </label>
                <input
                  type="text"
                  value={person.epitaph ?? ""}
                  onChange={(e) => updatePerson(index, "epitaph", e.target.value)}
                  placeholder="Ej. Esposa y madre ejemplar"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:bg-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* 6. TRANSCRIPCIÓN LITERAL EDITABLE */}
      <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200 space-y-2">
        <label htmlFor="raw-inscription" className="block text-sm font-semibold text-slate-900">
          Transcripción literal de la piedra
        </label>
        <p className="text-xs text-slate-500">
          Corrige el texto leído o déjalo vacío si no hay una transcripción útil.
        </p>
        <textarea
          id="raw-inscription"
          rows={5}
          value={rawInscription}
          onChange={(event) => setRawInscription(event.target.value)}
          placeholder="Texto visible en la lápida"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      {/* 7. BOTONES DE ACCIÓN FLOTANTES O INFERIORES */}
      <div className="pt-4 flex flex-col sm:flex-row gap-3">
        <button
          type="button"
          disabled={isSaving}
          onClick={handleConfirmSave}
          className="flex-1 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-bold text-white shadow-md hover:bg-blue-700 active:scale-[0.99] transition disabled:opacity-50 text-center"
        >
          {isSaving ? "Guardando fichas..." : "Confirmar y Guardar en el Registro"}
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={onRetake}
          className="rounded-xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
        >
          Descartar captura
        </button>
      </div>
    </div>
  );
}
