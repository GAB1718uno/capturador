import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";
import fs from "fs";
import path from "path";

// Asegurar que el directorio de base de datos y de fotos existan en disco (data/photos/)
const dataDir = path.resolve(process.cwd(), "data");
const photosDir = path.resolve(dataDir, "photos");

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
if (!fs.existsSync(photosDir)) {
  fs.mkdirSync(photosDir, { recursive: true });
}

const dbUrl = process.env.DATABASE_URL || `file:${path.join(dataDir, "local.db")}`;

export const client = createClient({
  url: dbUrl,
});

export const db = drizzle(client, { schema });

let isInitialized = false;

/**
 * Asegura que las tablas de la base de datos existan al iniciar la aplicación.
 */
export async function ensureDbInitialized() {
  if (isInitialized) return;

  await client.execute(`
    CREATE TABLE IF NOT EXISTS stones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      street TEXT,
      street_number TEXT,
      shared_epitaph TEXT,
      raw_inscription TEXT,
      uncertainties TEXT,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stone_id INTEGER NOT NULL REFERENCES stones(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      file_path TEXT NOT NULL,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
  `);

  await client.execute(`
    CREATE TABLE IF NOT EXISTS records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      stone_id INTEGER NOT NULL REFERENCES stones(id) ON DELETE CASCADE,
      photo_id INTEGER REFERENCES photos(id) ON DELETE SET NULL,
      order_index INTEGER NOT NULL DEFAULT 0,
      given_name TEXT,
      surnames TEXT,
      birth_date TEXT,
      birth_date_iso TEXT,
      death_date TEXT,
      death_date_iso TEXT,
      age TEXT,
      age_years INTEGER,
      epitaph TEXT,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
  `);

  // Migración segura si la tabla records ya existía sin la columna photo_id
  try {
    await client.execute(`ALTER TABLE records ADD COLUMN photo_id INTEGER REFERENCES photos(id) ON DELETE SET NULL;`);
  } catch {
    // Si la columna ya existe, SQLite lanzará error que ignoramos
  }

  isInitialized = true;
}
