import { guardarAnotacion, quitarAnotacion } from "@/app/(privado)/acciones";
import { Campo, Insignia, Opciones } from "@/componentes/campos";
import { Formulario } from "@/componentes/formulario";
import { ListaAtenciones } from "@/componentes/lista-atenciones";
import { ListaIncidencias } from "@/componentes/lista-incidencias";
import { asistenciaDe } from "@/modulos/asistencia";
import { listarAtenciones } from "@/modulos/atenciones";
import { resumenConductaDe, type FilaConducta } from "@/modulos/conducta";
import { listarIncidencias, POR_PAGINA } from "@/modulos/incidencias";
import { anotacionesDe } from "@/modulos/personas";
import { puede, type Usuario } from "@/permisos";
import { ASISTENCIA, CLASES_ANOTACION, fechaCorta, hoy } from "@/textos";

const TONO_ANOTACION = {
  antecedente: "neutro",
  seguimiento: "marca",
  reconocimiento: "exito",
  apoyo_acreditado: "proteccion",
} as const;

/** Historial integral de una persona. La página ya comprobó que el usuario puede verlo. */
export async function Historial({
  u,
  personaId,
  esEstudiante = false,
  cerrado,
}: {
  u: Usuario;
  personaId: number;
  esEstudiante?: boolean;
  /** La persona fue anonimizada: no admite anotaciones. */
  cerrado: boolean;
}) {
  const [{ filas, total }, atenciones, anotaciones, asistencia, conducta] = await Promise.all([
    listarIncidencias(u, { personaId }),
    listarAtenciones(u, { personaId }),
    anotacionesDe(personaId),
    asistenciaDe(personaId),
    esEstudiante ? resumenConductaDe(u, personaId) : Promise.resolve(undefined),
  ]);
  const anota = puede(u, "escribir_anotaciones") && !cerrado;

  return (
    <>
      {conducta && (
        <TablaConducta
          anio={conducta.anio}
          bimestres={conducta.bimestres}
          anual={conducta.anual}
        />
      )}

      {asistencia.presentes + asistencia.ausentes + asistencia.tardanzas > 0 && (
        <section className="space-y-2">
          <h2>Detalle de asistencia ({hoy().slice(0, 4)})</h2>
          <details className="tarjeta">
            <summary className="text-sm font-medium">
              {asistencia.presentes} presentes · {asistencia.ausentes} faltas ·{" "}
              {asistencia.tardanzas} tardanzas
            </summary>
            <ul className="mt-2 divide-y divide-slate-100 text-sm">
              {asistencia.novedades.map((r) => (
                <li key={r.id} className="py-1.5">
                  {fechaCorta(r.fecha)} · <strong>{ASISTENCIA[r.estado]}</strong>{" "}
                  {r.horaLlegada?.slice(0, 5)}
                  {r.motivo && ` · ${r.motivo}`}
                  {r.justificada && (
                    <span className="ml-2">
                      <Insignia tono="exito">Justificada</Insignia>
                    </span>
                  )}
                </li>
              ))}
              {asistencia.novedades.length === 0 && (
                <li className="py-1 text-slate-600">Sin faltas ni tardanzas registradas.</li>
              )}
            </ul>
          </details>
        </section>
      )}

      <section className="space-y-2">
        <h2>Anotaciones y apoyos acreditados</h2>
        {anotaciones.length > 0 ? (
          <ul className="lista">
            {anotaciones.map((a) => (
              <li key={a.id} className="space-y-1.5 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Insignia tono={TONO_ANOTACION[a.clase]}>
                    {CLASES_ANOTACION[a.clase]}
                  </Insignia>
                  <span className="apagado text-xs">{fechaCorta(a.fecha)}</span>
                </div>
                <p className="whitespace-pre-line wrap-anywhere text-sm text-slate-800">
                  {a.texto}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="apagado text-xs">
                    {a.fuente && `Fuente: ${a.fuente} · `}Registrado por {a.autor}
                  </p>
                  {anota && (
                    <Formulario
                      accion={quitarAnotacion.bind(null, a.id)}
                      boton="Anular"
                      secundario
                      confirmar="¿Anular esta anotación?"
                      className="print:hidden"
                    />
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="apagado">Sin anotaciones registradas.</p>
        )}

        {anota && (
          <details className="tarjeta print:hidden">
            <summary className="text-sm font-semibold text-marca">+ Agregar anotación</summary>
            <Formulario
              accion={guardarAnotacion.bind(null, personaId)}
              boton="Guardar anotación"
              limpiar
              className="mt-3 space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <Campo texto="Clase">
                  <select name="clase" required className="campo text-sm">
                    <Opciones de={CLASES_ANOTACION} />
                  </select>
                </Campo>
                <Campo texto="Fecha">
                  <input
                    type="date"
                    name="fecha"
                    required
                    max={hoy()}
                    defaultValue={hoy()}
                    className="campo text-sm"
                  />
                </Campo>
                <Campo texto="Fuente o documento">
                  <input name="fuente" placeholder="Opcional" className="campo text-sm" />
                </Campo>
              </div>
              <Campo
                texto="Descripción"
                ayuda="Reconocimiento: mérito o mejora destacada. Apoyo o autorización acreditada (num. 6.9): ajuste o permiso acreditado por la familia (ej. uso autorizado de dispositivo), sin consignar diagnósticos médicos."
              >
                <textarea name="texto" required rows={3} className="campo text-sm" />
              </Campo>
            </Formulario>
          </details>
        )}
      </section>

      <section className="space-y-2">
        <h2>Incidencias vinculadas ({total})</h2>
        {filas.length > 0 ? (
          <ListaIncidencias filas={filas} soloDe={personaId} />
        ) : (
          <p className="apagado">No participa en ninguna incidencia visible.</p>
        )}
        {total > POR_PAGINA && (
          <p className="apagado text-xs">Se muestran las {POR_PAGINA} más recientes.</p>
        )}
      </section>

      {atenciones.length > 0 && (
        <section className="space-y-2">
          <h2>Expedientes de atención ({atenciones.length})</h2>
          <ListaAtenciones atenciones={atenciones} />
        </section>
      )}
    </>
  );
}

function TablaConducta({
  anio,
  bimestres,
  anual,
}: {
  anio: number;
  bimestres: FilaConducta[];
  anual: FilaConducta;
}) {
  const tramos = [...bimestres, anual];
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2>Resumen de conducta por bimestre ({anio})</h2>
        <span className="apagado text-xs">DS N.° 021-2026-MINEDU, num. 5.7</span>
      </div>
      <div className="tarjeta overflow-x-auto p-0">
        <table className="w-full text-right text-xs sm:text-sm [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:py-2.5">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
            <tr>
              <th className="text-left font-semibold">Periodo</th>
              <th>Tardanzas injust.</th>
              <th>Faltas injust.</th>
              <th>Leves (con aviso)</th>
              <th>Graves</th>
              <th>Muy graves</th>
              <th>Correctivas</th>
              <th>Sanciones</th>
              <th>Méritos</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {tramos.map((t) => {
              const esTotal = !t.numero;
              const sanciones = [
                t.suspensiones > 0
                  ? `${t.suspensiones} susp. (${t.diasSuspendido} d)`
                  : null,
                t.matriculaCondicional ? "Mat. cond." : null,
                t.separacionDefinitiva ? "Sep. def." : null,
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <tr
                  key={t.etiqueta}
                  className={esTotal ? "bg-slate-50/90 font-semibold text-slate-900" : ""}
                >
                  <th className="text-left font-medium whitespace-nowrap">
                    {t.etiqueta}
                    {t.numero && (
                      <span className="block text-[11px] font-normal text-slate-500">
                        {fechaCorta(t.inicio).slice(0, 5)} – {fechaCorta(t.fin).slice(0, 5)}
                      </span>
                    )}
                  </th>
                  <td className="tabular-nums">{t.tardanzasInjustificadas}</td>
                  <td className="tabular-nums">{t.faltasInjustificadas}</td>
                  <td className="whitespace-nowrap tabular-nums">
                    {t.leves}
                    {t.levesComunicadas > 0 && (
                      <span className="text-xs text-slate-500"> ({t.levesComunicadas})</span>
                    )}
                  </td>
                  <td className="tabular-nums">{t.graves}</td>
                  <td className="tabular-nums">{t.muyGraves}</td>
                  <td className="tabular-nums">{t.medidasCorrectivas}</td>
                  <td className="whitespace-nowrap">{sanciones || "—"}</td>
                  <td className="tabular-nums">{t.reconocimientos}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="apagado text-xs">
        Solo contabiliza faltas del ámbito disciplinario como presunto responsable e inasistencias o
        tardanzas no justificadas. Los casos de protección y bienestar nunca restan conducta (RN-15).
      </p>
    </section>
  );
}
