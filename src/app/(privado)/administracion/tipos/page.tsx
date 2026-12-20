import type { Metadata } from "next";
import Link from "next/link";
import { guardarTipoIncidencia } from "@/app/(privado)/acciones";
import { Campo, Casilla, Gravedad, Insignia, Opciones } from "@/componentes/campos";
import { Formulario } from "@/componentes/formulario";
import { listarTipos } from "@/modulos/usuarios";
import { exigir } from "@/sesion";
import { AMBITOS, GRAVEDADES, periodoAlerta, VENTANAS } from "@/textos";

type Tipo = Awaited<ReturnType<typeof listarTipos>>[number];
const CUENTA = { incidencias: "veces", tardanzas: "tardanzas", faltas: "faltas" };

export const metadata: Metadata = { title: "Tipos de incidencia" };

export default async function Tipos() {
  await exigir("administrar");
  const tipos = await listarTipos();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1>Catálogo de tipos de incidencia</h1>
          <p className="apagado">
            Alineado al DS N.° 021-2026-MINEDU ({tipos.filter((t) => t.activo).length} activos). Los
            tipos de Protección nunca suman como faltas disciplinarias.
          </p>
        </div>
        <Link href="/administracion" className="enlace text-sm">
          Volver a Administración
        </Link>
      </div>

      <details className="tarjeta">
        <summary className="text-sm font-semibold text-marca">+ Agregar nuevo tipo</summary>
        <Formulario
          accion={guardarTipoIncidencia.bind(null, undefined)}
          boton="Crear tipo"
          limpiar
          className="mt-4 space-y-3"
        >
          <CamposTipo />
        </Formulario>
      </details>

      <ul className="lista">
        {tipos.map((t) => (
          <li key={t.id}>
            <details className="p-3.5">
              <summary className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex flex-wrap items-center gap-2 text-sm">
                  {t.codigoNorma && (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                      {t.codigoNorma}
                    </span>
                  )}
                  <strong
                    className={
                      t.activo ? "font-medium text-slate-900" : "text-slate-500 line-through"
                    }
                  >
                    {t.nombre}
                  </strong>
                </span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs">
                  {t.veces && (
                    <Insignia tono="neutro">
                      Alerta: {t.veces} {CUENTA[t.cuenta]} / {periodoAlerta(t)}
                    </Insignia>
                  )}
                  <Gravedad valor={t.gravedad} urgente={t.urgente} ambito={t.ambito} />
                </span>
              </summary>
              <Formulario
                accion={guardarTipoIncidencia.bind(null, t.id)}
                className="mt-4 space-y-3 border-t border-slate-100 pt-4"
              >
                <CamposTipo valores={t} />
              </Formulario>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}

function CamposTipo({ valores: v }: { valores?: Tipo }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo texto="Nombre">
          <input name="nombre" required defaultValue={v?.nombre} className="campo text-sm" />
        </Campo>
        <Campo texto="Gravedad sugerida">
          <select name="gravedad" defaultValue={v?.gravedad} className="campo text-sm">
            <Opciones de={GRAVEDADES} />
          </select>
        </Campo>
        <Campo
          texto="Ámbito"
          ayuda="Protección: el estudiante afectado no comete falta ni acumula reincidencias."
        >
          <select name="ambito" defaultValue={v?.ambito} className="campo text-sm">
            <Opciones de={AMBITOS} />
          </select>
        </Campo>
        <Campo texto="Numeral del DS 021-2026" ayuda="Opcional. Ejemplo: 7.3.1.c">
          <input name="codigoNorma" defaultValue={v?.codigoNorma ?? ""} className="campo text-sm" />
        </Campo>
      </div>
      <fieldset className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:grid-cols-3">
        <legend className="px-1 text-xs font-semibold text-slate-700">
          Alerta automática por reiteración
        </legend>
        <Campo texto={v && v.cuenta !== "incidencias" ? `Cuántas ${v.cuenta}` : "Cuántas veces"}>
          <input
            name="veces"
            type="number"
            min={2}
            defaultValue={v?.veces ?? ""}
            className="campo text-sm"
          />
        </Campo>
        <Campo texto="Ventana de conteo">
          <select name="ventana" defaultValue={v?.ventana ?? "dias"} className="campo text-sm">
            <Opciones de={VENTANAS} />
          </select>
        </Campo>
        <Campo texto="Cantidad de días" ayuda="Solo cuando la ventana es en días.">
          <input
            name="dias"
            type="number"
            min={1}
            defaultValue={v?.dias ?? ""}
            className="campo text-sm"
          />
        </Campo>
      </fieldset>
      <div className="flex flex-wrap gap-x-6">
        <Casilla nombre="urgente" texto="Marca urgente por defecto" marcada={v?.urgente} />
        <Casilla
          nombre="activo"
          texto="Disponible al registrar nuevas incidencias"
          marcada={v?.activo ?? true}
        />
      </div>
    </>
  );
}
