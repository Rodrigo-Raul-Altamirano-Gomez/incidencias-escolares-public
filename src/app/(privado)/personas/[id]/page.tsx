import type { Metadata } from "next";
import Link from "next/link";
import { anonimizarPersonas, guardarAcceso } from "@/app/(privado)/acciones";
import { registrar } from "@/bitacora";
import { Insignia } from "@/componentes/campos";
import { Formulario } from "@/componentes/formulario";
import { Historial } from "@/componentes/historial";
import { Imprimir } from "@/componentes/imprimir";
import { CamposAcceso, CamposAnonimizar } from "@/componentes/persona-campos";
import { actividadDe, veHistorial, verPersona } from "@/modulos/personas";
import { puede } from "@/permisos";
import { exigir, idDeRuta, negar } from "@/sesion";
import { aula, fechaHora, hoy, TIPOS_PERSONA } from "@/textos";

export const metadata: Metadata = { title: "Perfil" };

export default async function Persona({ params }: PageProps<"/personas/[id]">) {
  const u = await exigir("ver_personas");
  const id = idDeRuta((await params).id);
  const p = await verPersona(id);
  const historial = Boolean(p) && (await veHistorial(u, id));
  const administra = puede(u, "administrar") && !p?.anonimizadaEn;
  if (!p || (!historial && !puede(u, "administrar")))
    return negar(u, { tabla: "persona", registroId: id });
  await registrar({ accion: "ver", usuarioId: u.id, tabla: "persona", registroId: id });

  const actual = p.matriculas.find((m) => m.activa && m.anio === Number(hoy().slice(0, 4)));
  const datos = [
    ["DNI", p.dni],
    ["Celular", p.telefono],
    ["Cargo", p.cargo],
    ["Apoderado", [p.apoderadoNombre, p.apoderadoTelefono].filter(Boolean).join(" · ")],
    [
      "Historial de matrícula",
      p.matriculas
        .map((m) => `${m.anio}: ${aula(m.grado, m.seccion)}${m.activa ? "" : " (anterior)"}`)
        .join(" · "),
    ],
  ].filter(([, v]) => v);

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Insignia tono="marca">{TIPOS_PERSONA[p.tipo]}</Insignia>
            {actual && <Insignia tono="neutro">{aula(actual.grado, actual.seccion)}</Insignia>}
            {p.anonimizadaEn ? (
              <Insignia tono="grave">Anonimizada el {fechaHora(p.anonimizadaEn)}</Insignia>
            ) : !p.activo ? (
              <Insignia tono="neutro">Inactivo / retirado</Insignia>
            ) : null}
          </div>
          <h1>{p.nombre}</h1>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          {administra && (
            <Link href={`/personas/${id}/editar`} className="boton-2">
              Editar datos
            </Link>
          )}
          {historial && puede(u, "escribir_anotaciones") && <Imprimir tabla="persona" id={id} />}
        </div>
      </header>

      <dl className="tarjeta grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        {datos.map(([titulo, valor]) => (
          <div key={titulo}>
            <dt className="inline font-medium text-slate-600">{titulo}: </dt>
            <dd className="inline text-slate-900">{valor}</dd>
          </div>
        ))}
        {datos.length === 0 && <div className="apagado">Sin datos adicionales registrados.</div>}
      </dl>

      {administra && p.tipo === "trabajador" && (
        <details className="tarjeta print:hidden" open={!p.acceso}>
          <summary className="text-sm font-semibold text-marca">
            {p.acceso
              ? `Acceso al sistema: ${p.acceso.correo}${p.acceso.activo ? "" : " (desactivado)"}`
              : "Otorgar acceso al sistema"}
          </summary>
          <Formulario accion={guardarAcceso.bind(null, id)} className="mt-3 space-y-3">
            <CamposAcceso valores={p.acceso} />
          </Formulario>
        </details>
      )}

      {administra && p.id !== u.personaId && (
        <details className="tarjeta print:hidden">
          <summary className="text-sm font-semibold text-slate-700">
            Anonimizar datos personales
          </summary>
          <Formulario
            accion={anonimizarPersonas}
            boton="Anonimizar definitivamente"
            secundario
            confirmar={`¿Borrar para siempre los datos de ${p.nombre}? Esta acción no se puede deshacer.`}
            className="mt-3 space-y-3"
          >
            <input type="hidden" name="personas" value={id} />
            <CamposAnonimizar />
          </Formulario>
        </details>
      )}

      {historial && (
        <Historial
          u={u}
          personaId={id}
          esEstudiante={p.tipo === "estudiante"}
          cerrado={Boolean(p.anonimizadaEn)}
        />
      )}
      {historial && u.funcion === "director" && p.acceso && (
        <Actividad usuarioId={p.acceso.id} />
      )}
    </>
  );
}

const HIZO: Record<string, string> = { crear: "Creó", modificar: "Modificó", importar: "Importó" };

/** Lo que un trabajador registró o modificó. Solo para el director. */
async function Actividad({ usuarioId }: { usuarioId: string }) {
  const actividad = await actividadDe(usuarioId);
  return (
    <details className="tarjeta print:hidden">
      <summary className="text-sm font-semibold text-marca">
        Actividad reciente en el sistema
      </summary>
      <ul className="mt-2 divide-y divide-slate-100 text-sm">
        {actividad.map((b) => (
          <li key={b.id} className="py-1.5">
            {fechaHora(b.fecha)} · {HIZO[b.accion]} {b.tabla?.replace("_", " ")} {b.registroId}
          </li>
        ))}
        {actividad.length === 0 && <li className="py-1 text-slate-600">Sin registros aún.</li>}
      </ul>
    </details>
  );
}
