import { sqliteTable, text, integer, uniqueIndex } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

/**
 * Tabla stones: representa la lápida física.
 * La calle, el número y las fotos generales pertenecen a la piedra.
 */
export const stones = sqliteTable("stones", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  clientId: text("client_id"),
  remoteSepulturaId: integer("remote_sepultura_id"),
  syncStatus: text("sync_status").notNull().default("not_required"),
  remoteCaptureId: integer("remote_capture_id"),
  lastSyncError: text("last_sync_error"),
  street: text("street"), // Calle escrita por la persona en la sesión
  streetNumber: text("street_number"), // Número escrito por la persona en la sesión
  sharedEpitaph: text("shared_epitaph"), // Verso o dedicatoria común a toda la piedra
  rawInscription: text("raw_inscription"), // Transcripción del texto leído
  uncertainties: text("uncertainties", { mode: "json" }).$type<string[]>(), // Dudas / incertidumbres detectadas
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`), // Fecha de alta
}, (table) => [uniqueIndex("stones_client_id_unique").on(table.clientId)]);

/**
 * Tabla photos: fotos asociadas a la lápida o al fallecido.
 * primary = foto general de la lápida
 * detail  = foto/retrato del fallecido (cerámica, medalla o grabado)
 */
export const photos = sqliteTable("photos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  stoneId: integer("stone_id")
    .notNull()
    .references(() => stones.id, { onDelete: "cascade" }), // Relación con la lápida
  type: text("type").notNull().$type<"primary" | "detail">(), // primary | detail (foto del fallecido)
  filePath: text("file_path").notNull(), // Ruta en disco (data/photos/...)
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

/**
 * Tabla records: fichas de personas fallecidas.
 * Una lápida puede contener múltiples personas (fichas).
 * photoId: enlaza la foto/retrato de esta persona específica si se capturó.
 */
export const records = sqliteTable("records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  stoneId: integer("stone_id")
    .notNull()
    .references(() => stones.id, { onDelete: "cascade" }), // Relación con la lápida
  photoId: integer("photo_id").references(() => photos.id, { onDelete: "set null" }), // Foto del fallecido si la hubiera
  orderIndex: integer("order_index").notNull().default(0), // Orden de lectura o aparición en la piedra
  givenName: text("given_name"), // Nombre de pila
  surnames: text("surnames"), // Apellidos en el orden grabado
  birthDate: text("birth_date"), // Fecha de nacimiento tal como está grabada
  birthDateIso: text("birth_date_iso"), // YYYY-MM-DD solo si es unívoco
  deathDate: text("death_date"), // Fecha de defunción tal como está grabada
  deathDateIso: text("death_date_iso"), // YYYY-MM-DD solo si es unívoco
  age: text("age"), // Edad tal como está grabada ("72 años") o calculada
  ageYears: integer("age_years"), // Número entero de años solo si es unívoco o calculado
  epitaph: text("epitaph"), // Epitafio personal exclusivo de esta persona
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});

export type Stone = typeof stones.$inferSelect;
export type NewStone = typeof stones.$inferInsert;
export type Record = typeof records.$inferSelect;
export type NewRecord = typeof records.$inferInsert;
export type Photo = typeof photos.$inferSelect;
export type NewPhoto = typeof photos.$inferInsert;
