import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as esquema from "./esquema";

// En desarrollo, Next recarga los módulos: se reutiliza la misma conexión.
const global = globalThis as unknown as { pool?: Pool };

const pool = (global.pool ??= new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
}));

export const db = drizzle(pool, { schema: esquema, casing: "snake_case" });

/** La base de datos o una transacción en curso. */
export type Conexion = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];
