import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as esquema from "../src/db/esquema";

export const db = drizzle(new PGlite(), { schema: esquema, casing: "snake_case" });

await migrate(db, { migrationsFolder: "src/db/migraciones" });
