import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const ruta = (r: string) => fileURLToPath(new URL(r, import.meta.url));

export default defineConfig({
  resolve: {
    alias: [
      // Las pruebas usan un PostgreSQL en memoria; no necesitan servidor ni tocan datos reales.
      { find: /^@\/db$/, replacement: ruta("./pruebas/db.ts") },
      { find: /^@\//, replacement: ruta("./src/") },
    ],
  },
  test: {
    include: ["pruebas/**/*.test.ts"],
    env: {
      BETTER_AUTH_URL: "http://localhost:3000",
      BETTER_AUTH_SECRET: "secreto-solo-para-pruebas-automaticas",
      GOOGLE_CLIENT_ID: "cliente",
      GOOGLE_CLIENT_SECRET: "clave",
    },
  },
});
