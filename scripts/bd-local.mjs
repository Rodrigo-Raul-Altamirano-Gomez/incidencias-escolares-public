// Crea (la primera vez) y enciende la base de datos de desarrollo, en .postgres/, puerto 5433.
// Es independiente de cualquier otro PostgreSQL del equipo.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const BIN = process.env.PG_BIN ?? "C:/Program Files/PostgreSQL/18/bin";
const DATOS = resolve(".postgres");
const ENV = ".env.local";
const pg = (programa, args, opciones) =>
  execFileSync(`${BIN}/${programa}`, args, { stdio: "ignore", ...opciones });

const nueva = !existsSync(DATOS);
const clave = randomBytes(18).toString("hex");

if (nueva) {
  writeFileSync(".clave.tmp", clave);
  try {
    pg("initdb", ["-D", DATOS, "-U", "incidencias", "-A", "scram-sha-256", "--pwfile=.clave.tmp", "-E", "UTF8", "--locale=C"]);
  } finally {
    rmSync(".clave.tmp");
  }
}

let encendida = true;
try {
  pg("pg_ctl", ["-D", DATOS, "status"]);
} catch {
  encendida = false;
}
if (!encendida)
  pg("pg_ctl", ["-D", DATOS, "-o", "-p 5433 -c listen_addresses=127.0.0.1", "-l", `${DATOS}.log`, "-w", "start"]);

if (nueva) {
  pg("createdb", ["-h", "127.0.0.1", "-p", "5433", "-U", "incidencias", "incidencias"], {
    env: { ...process.env, PGPASSWORD: clave },
  });
  const url = `DATABASE_URL=postgresql://incidencias:${clave}@127.0.0.1:5433/incidencias`;
  const env = readFileSync(existsSync(ENV) ? ENV : ".env.example", "utf8");
  writeFileSync(ENV, env.replace(/^DATABASE_URL=.*$/m, url));
}
console.log("Base de datos lista en el puerto 5433.");
