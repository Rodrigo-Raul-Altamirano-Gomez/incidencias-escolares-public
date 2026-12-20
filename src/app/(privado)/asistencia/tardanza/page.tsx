import type { Metadata } from "next";
import Link from "next/link";
import { NOTA_PROHIBICION_INGRESO } from "@/modulos/asistencia";
import { seccionesActivas } from "@/modulos/personas";
import { exigir } from "@/sesion";
import { Tardanza } from "./tardanza";

export const metadata: Metadata = { title: "Anotar tardanza" };

export default async function AnotarTardanza() {
  await exigir("pasar_asistencia");
  const aulas = await seccionesActivas();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>Anotar tardanza en puerta</h1>
        <Link href="/asistencia" className="enlace text-sm">
          Volver a secciones
        </Link>
      </div>
      <p className="rounded-xl border border-marca/25 bg-marca-suave/60 p-3 text-sm text-slate-800">
        {NOTA_PROHIBICION_INGRESO}
      </p>
      <Tardanza aulas={aulas} />
    </div>
  );
}
