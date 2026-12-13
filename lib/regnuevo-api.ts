const configuredApiUrl = process.env.NEXT_PUBLIC_REGNUEVO_API_URL?.trim();

export function regnuevoApiUrl(path: string): string {
  if (!configuredApiUrl) {
    throw new Error("Falta configurar NEXT_PUBLIC_REGNUEVO_API_URL para guardar en regnuevo.");
  }

  return `${configuredApiUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}
