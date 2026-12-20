import type { Metadata } from "next";
import Link from "next/link";
import { guardarCorreccion } from "@/app/(privado)/acciones";
import { Campo } from "@/componentes/campos";
import { Formulario } from "@/componentes/formulario";
import { CamposIncidencia } from "@/componentes/incidencia-campos";
import { verIncidencia } from "@/modulos/incidencias";
import { seccionesActivas } from "@/modulos/personas";
import { listarTipos } from "@/modulos/usuarios";
import { idDeRuta, negar, usuarioActual } from "@/sesion";
import { codigoIncidencia, hoy } from "@/textos";

export async function generateMetadata({
  params,
}: PageProps<"/incidencias/[id]/editar">): Promise<Metadata> {
  const { id } = await params;
  return { title: /^\d+$/.test(id) ? `Corregir ${codigoIncidencia(Number(id))}` : "Incidencia" };
}

export default async function Corregir({ params }: PageProps<"/incidencias/[id]/editar">) {
  const u = await usuarioActual();
  const id = idDeRuta((await params).id);
  const i = await verIncidencia(u, id);
  if (!i?.corrige) return negar(u, { tabla: "incidencia", registroId: id });

  const [todosTipos, aulas] = await Promise.all([listarTipos(), seccionesActivas()]);
  // Los tipos actuales de la incidencia se ofrecen aunque se hayan desactivado después.
  const tipos = todosTipos.filter((t) => t.activo || i.tipoIds.includes(t.id));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>Corregir {codigoIncidencia(id)}</h1>
        <Link href={`/incidencias/${id}`} className="enlace text-sm">
          Volver sin cambiar
        </Link>
      </div>
      <div className="tarjeta">
        <Formulario accion={guardarCorreccion.bind(null, id)} boton="Guardar corrección">
          <CamposIncidencia
            tipos={tipos}
            aulas={aulas}
            hoy={hoy()}
            valores={{
              ...i,
              participantes: i.participantes.map((p) => ({
                personaId: p.personaId ?? undefined,
                nombre: p.nombre ?? undefined,
                papel: p.papel,
                detalle: p.detalle ?? undefined,
              })),
            }}
          />
          <div className="border-t border-slate-200 pt-4">
            <Campo
              texto="Motivo de la corrección"
              ayuda="Quedará constancia de la versión anterior en el historial de cambios."
            >
              <input name="motivo" required className="campo" />
            </Campo>
          </div>
        </Formulario>
      </div>
    </div>
  );
}
