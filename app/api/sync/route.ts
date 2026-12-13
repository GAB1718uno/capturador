import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, ensureDbInitialized } from "@/lib/db";
import { stones, records } from "@/lib/db/schema";

export const runtime = "nodejs";

export async function GET() {
  try {
    await ensureDbInitialized();
    const pending = await db
      .select({
        stoneId: stones.id,
        clientId: stones.clientId,
        sepulturaId: stones.remoteSepulturaId,
        street: stones.street,
        streetNumber: stones.streetNumber,
        syncStatus: stones.syncStatus,
      })
      .from(stones)
      .where(eq(stones.syncStatus, "pending"));

    const queue = await Promise.all(
      pending.map(async (stone) => {
        const people = await db
          .select({ id: records.id })
          .from(records)
          .where(eq(records.stoneId, stone.stoneId));
        return { ...stone, recordsCount: people.length };
      })
    );
    return NextResponse.json({ pending: queue });
  } catch (error) {
    console.error("Error al consultar la cola de sincronización:", error);
    return NextResponse.json(
      { error: "No se pudo consultar la cola de sincronización." },
      { status: 500 }
    );
  }
}
