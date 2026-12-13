import { regnuevoApiUrl } from "@/lib/regnuevo-api";

interface PendingCapturePayload {
  clientId: string;
  sepulturaId: number;
  street: string | null;
  streetNumber: string | null;
  sharedEpitaph: string | null;
  rawInscription: string | null;
  uncertainties: string[];
  people: Array<Record<string, unknown>>;
  primaryPhoto: { contentType: string; base64: string };
  portraitPhotos: Array<{ contentType: string; base64: string }>;
}

interface SyncResult {
  captureId: number;
  recordsCount: number;
}

function decodeImage(image: { contentType: string; base64: string }): Blob {
  const bytes = Uint8Array.from(atob(image.base64), (character) =>
    character.charCodeAt(0)
  );
  return new Blob([bytes], { type: image.contentType });
}

export async function syncPendingCapture(stoneId: number): Promise<SyncResult> {
  const localResponse = await fetch(`/api/sync/${stoneId}`);
  const payload = (await localResponse.json()) as
    | PendingCapturePayload
    | { error?: string };
  if (!localResponse.ok || !("clientId" in payload)) {
    throw new Error(
      "error" in payload ? payload.error : "No se pudo cargar la captura pendiente."
    );
  }

  const formData = new FormData();
  formData.append("clientId", payload.clientId);
  formData.append("street", payload.street ?? "");
  formData.append("streetNumber", payload.streetNumber ?? "");
  formData.append("sharedEpitaph", payload.sharedEpitaph ?? "");
  formData.append("rawInscription", payload.rawInscription ?? "");
  formData.append("uncertainties", JSON.stringify(payload.uncertainties));
  formData.append("people", JSON.stringify(payload.people));
  formData.append("primaryPhoto", decodeImage(payload.primaryPhoto), "primary.jpg");
  payload.portraitPhotos.forEach((photo, index) => {
    formData.append(
      "portraitPhotos",
      decodeImage(photo),
      `portrait-${index + 1}.jpg`
    );
  });

  const remoteResponse = await fetch(
    regnuevoApiUrl(`/sepulturas/${encodeURIComponent(String(payload.sepulturaId))}/capturas`),
    {
      method: "POST",
      body: formData,
      credentials: "include",
    }
  );
  const remote = (await remoteResponse.json()) as {
    ok?: boolean;
    msg?: string;
    capture?: { id?: number };
    people?: unknown[];
  };
  const remoteCaptureId = remote.capture?.id;
  if (
    !remoteResponse.ok ||
    remote.ok !== true ||
    typeof remoteCaptureId !== "number" ||
    !Number.isSafeInteger(remoteCaptureId) ||
    !Array.isArray(remote.people)
  ) {
    throw new Error(remote.msg || "Regnuevo no aceptó la captura pendiente.");
  }

  const confirmationResponse = await fetch(`/api/sync/${stoneId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      clientId: payload.clientId,
      remoteCaptureId,
    }),
  });
  if (!confirmationResponse.ok) {
    throw new Error("Regnuevo guardó la captura, pero no se pudo marcar como sincronizada localmente.");
  }

  return {
    captureId: remoteCaptureId,
    recordsCount: remote.people.length,
  };
}
