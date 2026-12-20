import type { Metadata } from "next";
import Link from "next/link";
import { guardarDatosPersona } from "@/app/(privado)/acciones";
import { Formulario } from "@/componentes/formulario";
import { CamposPersona } from "@/componentes/persona-campos";
import { verPersona } from "@/modulos/personas";
import { exigir, idDeRuta, negar } from "@/sesion";
import { hoy } from "@/textos";

export const metadata: Metadata = { title: "Corregir datos" };

export default async function EditarPersona({ params }: PageProps<"/personas/[id]/editar">) {
  const u = await exigir("administrar");
  const id = idDeRuta((await params).id);
  const p = await verPersona(id);
  if (!p || p.anonimizadaEn) return negar(u, { tabla: "persona", registroId: id });
  const actual = p.matriculas.find((m) => m.activa && m.anio === Number(hoy().slice(0, 4)));

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1>Corregir datos</h1>
      <div className="tarjeta">
        <Formulario accion={guardarDatosPersona.bind(null, id)}>
          <CamposPersona valores={{ ...p, grado: actual?.grado, seccion: actual?.seccion }} />
        </Formulario>
      </div>
      <Link href={`/personas/${id}`} className="enlace">
        Volver sin cambiar
      </Link>
    </div>
  );
}
