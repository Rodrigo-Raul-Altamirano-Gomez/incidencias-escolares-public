import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { guardarLista } from "@/app/(privado)/acciones";
import { Formulario } from "@/componentes/formulario";
import { registrar } from "@/bitacora";
import { listaDe } from "@/modulos/asistencia";
import { exigir } from "@/sesion";
import { aula, fechaCorta, hoy } from "@/textos";
import { Alumnos } from "./alumnos";

export const metadata: Metadata = { title: "Pasar lista" };

export default async function Lista({ searchParams }: PageProps<"/asistencia/lista">) {
  const u = await exigir("pasar_asistencia");
  const { fecha, grado, seccion } = await searchParams;
  if (
    typeof fecha !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
    fecha > hoy() ||
    !/^[1-5]$/.test(String(grado)) ||
    !/^[A-Z]$/.test(String(seccion))
  )
    notFound();
  const s = { grado: Number(grado), seccion: String(seccion) };
  const alumnos = await listaDe(s, fecha);
  if (alumnos.length === 0) notFound();
  const detalle = { aula: aula(s.grado, s.seccion), fecha };
  await registrar({ accion: "ver", usuarioId: u.id, tabla: "asistencia", detalle });
  const tomada = alumnos.some((a) => a.estado && a.estado !== "tardanza");

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1>
        {aula(s.grado, s.seccion)} · {fechaCorta(fecha)}
      </h1>
      <p className="apagado">
        {tomada
          ? "Esta lista ya se pasó. Corrige lo que haga falta y guarda."
          : "Todos aparecen presentes. Marca solo a quienes faltaron o llegaron tarde."}
      </p>
      <Formulario accion={guardarLista.bind(null, s, fecha)} boton="Guardar lista">
        <Alumnos alumnos={alumnos} tomada={tomada} />
      </Formulario>
      <Link href={`/asistencia?fecha=${fecha}`} className="enlace">
        Volver a las secciones
      </Link>
    </div>
  );
}
