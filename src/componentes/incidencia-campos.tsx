"use client";

import { useMemo, useState } from "react";
import { Campo, Gravedad, Insignia, Opciones } from "@/componentes/campos";
import {
  Participantes,
  type AulaActiva,
  type Participante,
} from "@/componentes/participantes";
import {
  GRAVEDADES,
  LUGARES,
  MEDIOS,
  normalizar,
  SUBTIPOS_CORRECTIVA,
} from "@/textos";

export type TipoCatalogo = {
  id: number;
  nombre: string;
  gravedad: keyof typeof GRAVEDADES;
  urgente: boolean;
  ambito: "disciplina" | "proteccion";
  codigoNorma: string | null;
};

export type Valores = {
  tipoIds: number[];
  gravedad: keyof typeof GRAVEDADES;
  urgente: boolean;
  dudaGravedad?: boolean;
  relato: string;
  fecha: string | null;
  hora: string | null;
  fechaAproximada: string | null;
  lugar: string | null;
  participantes: Participante[];
};

const NIVEL = { leve: 1, grave: 2, muy_grave: 3 } as const;

function clasificarSeleccion(elegidos: TipoCatalogo[]) {
  let gravedad: keyof typeof GRAVEDADES = "leve";
  for (const t of elegidos) if (NIVEL[t.gravedad] > NIVEL[gravedad]) gravedad = t.gravedad;
  return {
    gravedad,
    urgente: elegidos.some((t) => t.urgente),
    ambito:
      elegidos.length > 0 && elegidos.every((t) => t.ambito === "proteccion")
        ? ("proteccion" as const)
        : ("disciplina" as const),
  };
}

type PestanaTipo = "leve" | "grave" | "muy_grave" | "proteccion";

/** Campos estructurados en bloques para registrar o corregir una incidencia (RF-09, RF-10, RF-30). */
export function CamposIncidencia({
  tipos,
  hoy,
  aulas = [],
  valores: v,
  desdeAlerta,
  permitirAccionInmediata = false,
}: {
  tipos: TipoCatalogo[];
  hoy: string;
  aulas?: AulaActiva[];
  valores?: Valores;
  /** Tipo (opcional) y persona ya elegidos al venir de una alerta de reiteración. */
  desdeAlerta?: { tipo?: TipoCatalogo; persona: Participante };
  /** Solo en /incidencias/nueva: permite registrar medida inmediata y cerrar leves en un paso. */
  permitirAccionInmediata?: boolean;
}) {
  const inicialesIds = v?.tipoIds ?? (desdeAlerta?.tipo ? [desdeAlerta.tipo.id] : []);
  const tipoInicial = tipos.find((t) => t.id === inicialesIds[0]);
  const pestanaInicial: PestanaTipo =
    tipoInicial?.ambito === "proteccion"
      ? "proteccion"
      : (tipoInicial?.gravedad ?? "leve");

  const [tipoIds, setTipoIds] = useState<number[]>(inicialesIds);
  const [pestana, setPestana] = useState<PestanaTipo>(pestanaInicial);
  const [filtroTipo, setFiltroTipo] = useState("");
  const [gravedad, setGravedad] = useState<keyof typeof GRAVEDADES>(
    v?.gravedad ?? desdeAlerta?.tipo?.gravedad ?? "leve",
  );
  const [urgente, setUrgente] = useState(v?.urgente ?? desdeAlerta?.tipo?.urgente ?? false);
  const [dudaGravedad, setDudaGravedad] = useState(v?.dudaGravedad ?? false);

  // Estado del bloque opcional de acción inmediata (solo en registro nuevo).
  const [subtipoCorrectiva, setSubtipoCorrectiva] = useState("");
  const [medidaInmediata, setMedidaInmediata] = useState("");
  const [comunicadoFamilia, setComunicadoFamilia] = useState(false);
  const [cerrarInmediatamente, setCerrarInmediatamente] = useState(false);

  const elegidos = useMemo(
    () => tipos.filter((t) => tipoIds.includes(t.id)),
    [tipos, tipoIds],
  );
  const sugerido = useMemo(() => clasificarSeleccion(elegidos), [elegidos]);

  const requiereRecordatorioSiseve = elegidos.some(
    (t) =>
      t.ambito === "proteccion" && t.gravedad === "muy_grave" ||
      ["7.3.1.e", "7.3.2.c", "7.3.2.d", "7.3.2.g"].includes(t.codigoNorma ?? ""),
  );

  const alternarTipo = (t: TipoCatalogo) => {
    const nuevosIds = tipoIds.includes(t.id)
      ? tipoIds.filter((x) => x !== t.id)
      : [...tipoIds, t.id];
    setTipoIds(nuevosIds);
    const nuevosElegidos = tipos.filter((x) => nuevosIds.includes(x.id));
    if (nuevosElegidos.length > 0) {
      const c = clasificarSeleccion(nuevosElegidos);
      setGravedad(c.gravedad);
      setUrgente(c.urgente);
      if (c.gravedad !== "leve") setCerrarInmediatamente(false);
    }
  };

  const filtroLimpio = normalizar(filtroTipo);
  const tiposMostrados = useMemo(() => {
    if (filtroLimpio) {
      return tipos.filter(
        (t) =>
          normalizar(t.nombre).includes(filtroLimpio) ||
          normalizar(t.codigoNorma ?? "").includes(filtroLimpio),
      );
    }
    return tipos.filter((t) =>
      pestana === "proteccion"
        ? t.ambito === "proteccion"
        : t.ambito === "disciplina" && t.gravedad === pestana,
    );
  }, [filtroLimpio, pestana, tipos]);

  const puedeCerrarEnUnPaso =
    permitirAccionInmediata &&
    gravedad === "leve" &&
    !dudaGravedad &&
    sugerido.ambito === "disciplina";

  return (
    <div className="space-y-6">
      {/* Bloque 1: Clasificación multi-tipo */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold">1. Clasificación del hecho</h2>
          <span className="apagado text-xs">Puedes marcar uno o varios tipos</span>
        </div>

        <input type="hidden" name="tipoIds" value={JSON.stringify(tipoIds)} />

        {elegidos.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 rounded-xl border border-marca/25 bg-marca-suave/50 p-2.5">
            {elegidos.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => alternarTipo(t)}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-marca/30 bg-white px-2.5 py-1 text-left text-xs font-medium text-slate-900 shadow-2xs hover:border-red-400 hover:bg-red-50"
                title="Quitar tipo"
              >
                {t.codigoNorma && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                    {t.codigoNorma}
                  </span>
                )}
                <span>{t.nombre}</span>
                <span aria-hidden="true" className="font-bold text-slate-500">
                  ×
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
            Selecciona al menos un tipo de la lista inferior.
          </p>
        )}

        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1" role="tablist" aria-label="Categorías de tipos">
              {(
                [
                  ["leve", "Faltas leves"],
                  ["grave", "Faltas graves"],
                  ["muy_grave", "Muy graves"],
                  ["proteccion", "Protección y bienestar"],
                ] as const
              ).map(([clave, texto]) => {
                const seleccionadosAqui = elegidos.filter((t) =>
                  clave === "proteccion"
                    ? t.ambito === "proteccion"
                    : t.ambito === "disciplina" && t.gravedad === clave,
                ).length;
                const activa = !filtroLimpio && pestana === clave;
                return (
                  <button
                    key={clave}
                    type="button"
                    role="tab"
                    aria-selected={activa}
                    onClick={() => {
                      setFiltroTipo("");
                      setPestana(clave);
                    }}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                      activa
                        ? "border-marca bg-marca text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span>{texto}</span>
                    {seleccionadosAqui > 0 && (
                      <span
                        className={`rounded-full px-1.5 text-[11px] font-semibold ${
                          activa ? "bg-white text-marca" : "bg-marca text-white"
                        }`}
                      >
                        {seleccionadosAqui}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <input
              type="search"
              value={filtroTipo}
              onChange={(e) => setFiltroTipo(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
              placeholder="Buscar tipo o código…"
              aria-label="Buscar tipo de incidencia"
              className="campo sm:w-56 text-xs"
            />
          </div>

          <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
            {tiposMostrados.map((t) => {
              const marcado = tipoIds.includes(t.id);
              return (
                <label
                  key={t.id}
                  className={`flex min-h-10 cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 text-sm transition-colors ${
                    marcado
                      ? "border-marca bg-white font-medium shadow-2xs"
                      : "border-transparent bg-white/80 hover:border-slate-200 hover:bg-white"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={marcado}
                    onChange={() => alternarTipo(t)}
                    className="mt-0.5 size-4 shrink-0 accent-marca"
                  />
                  <span className="flex-1 leading-snug">
                    {t.nombre}{" "}
                    {t.codigoNorma && (
                      <span className="font-mono text-xs text-slate-500">({t.codigoNorma})</span>
                    )}
                  </span>
                  <span className="shrink-0">
                    {t.ambito === "proteccion" ? (
                      <Insignia tono="proteccion">Protección</Insignia>
                    ) : (
                      <Insignia tono={t.gravedad}>{GRAVEDADES[t.gravedad]}</Insignia>
                    )}
                  </span>
                </label>
              );
            })}
            {tiposMostrados.length === 0 && (
              <p className="p-3 text-center text-sm text-slate-500">
                No hay tipos que coincidan con «{filtroTipo}».
              </p>
            )}
          </div>
        </div>

        {requiereRecordatorioSiseve && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
            <strong>Recordatorio de protocolo:</strong> si el hecho involucra violencia escolar o de
            personal hacia un estudiante, este registro interno no reemplaza el reporte obligatorio
            en el portal <strong>SíseVe</strong> ni las medidas de protección inmediatas.
          </p>
        )}

        <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-12 sm:items-center">
          <div className="sm:col-span-5">
            <Campo texto="Gravedad del caso">
              <select
                name="gravedad"
                required
                value={gravedad}
                onChange={(e) => {
                  const g = e.target.value as keyof typeof GRAVEDADES;
                  setGravedad(g);
                  if (g !== "leve") setCerrarInmediatamente(false);
                }}
                className="campo"
              >
                <Opciones de={GRAVEDADES} />
              </select>
            </Campo>
          </div>
          <div className="space-y-1 sm:col-span-7 sm:pt-5">
            <label className="flex min-h-9 items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                name="urgente"
                checked={urgente}
                onChange={(e) => setUrgente(e.target.checked)}
                className="size-4.5 accent-marca"
              />
              <span>Requiere atención urgente (aviso inmediato)</span>
            </label>
            <label className="flex min-h-9 items-center gap-2.5 text-sm text-slate-700">
              <input
                type="checkbox"
                name="dudaGravedad"
                checked={dudaGravedad}
                onChange={(e) => {
                  setDudaGravedad(e.target.checked);
                  if (e.target.checked) setCerrarInmediatamente(false);
                }}
                className="size-4.5 accent-marca"
              />
              <span>Tengo duda sobre la gravedad (dirime el Comité, 7.2.a)</span>
            </label>
          </div>
        </div>
      </section>

      {/* Bloque 2: Personas involucradas */}
      <section className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold">2. Personas involucradas</h2>
          <span className="apagado text-xs">Elige grado y sección para ver todo el salón</span>
        </div>
        <Participantes
          aulas={aulas}
          iniciales={v?.participantes ?? (desdeAlerta ? [desdeAlerta.persona] : undefined)}
        />
      </section>

      {/* Bloque 3: Hechos, fecha y lugar */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold">3. Descripción objetiva de los hechos</h2>
        <Campo
          texto="¿Qué ocurrió?"
          ayuda="Describe hechos observables de forma objetiva, sin calificativos ni juicios anticipados (DS 021-2026, num. 8.2)."
        >
          <textarea
            name="relato"
            required
            rows={5}
            defaultValue={v?.relato}
            placeholder="Ej.: Durante el cambio de hora en el aula de 3.° B, se observó que…"
            className="campo"
          />
        </Campo>

        <div className="grid gap-3 sm:grid-cols-3">
          <Campo texto="Fecha del hecho">
            <input
              type="date"
              name="fecha"
              max={hoy}
              defaultValue={v ? (v.fecha ?? "") : hoy}
              className="campo"
            />
          </Campo>
          <Campo texto="Hora aproximada">
            <input type="time" name="hora" defaultValue={v?.hora?.slice(0, 5)} className="campo" />
          </Campo>
          <Campo texto="Lugar">
            <select name="lugar" defaultValue={v?.lugar ?? ""} className="campo">
              <Opciones de={LUGARES} vacia="Sin precisar" />
            </select>
          </Campo>
        </div>

        <details open={Boolean(v?.fechaAproximada)} className="text-sm">
          <summary className="enlace text-xs">¿No se conoce la fecha exacta?</summary>
          <div className="mt-2">
            <Campo
              texto="Referencia temporal aproximada"
              ayuda="Si no sabes el día exacto, borra la fecha de arriba y escribe p. ej. «segunda semana de abril»."
            >
              <input
                name="fechaAproximada"
                defaultValue={v?.fechaAproximada ?? ""}
                className="campo"
              />
            </Campo>
          </div>
        </details>
      </section>

      {/* Bloque 4: Medida inmediata y cierre en un paso (solo al registrar una nueva) */}
      {permitirAccionInmediata && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">
                4. Acción inmediata realizada <span className="font-normal text-slate-500">(opcional)</span>
              </h2>
              <p className="apagado text-xs">
                {sugerido.ambito === "proteccion"
                  ? "Orientación (5.8): registra la contención o medida de resguardo inmediata brindada al estudiante."
                  : gravedad === "leve"
                    ? "Orientación (8.3.1): en faltas leves puedes dejar anotada la medida correctiva y cerrarla aquí mismo."
                    : "Orientación (8.1): anota la contención inmediata realizada antes de que TOE / Dirección asuma el caso."}
              </p>
            </div>
            <Gravedad
              valor={gravedad}
              urgente={urgente}
              dudaGravedad={dudaGravedad}
              ambito={sugerido.ambito}
            />
          </div>

          {sugerido.ambito === "disciplina" && gravedad === "leve" && (
            <Campo texto="Medida correctiva formativa aplicada (8.3.1)">
              <select
                name="subtipoCorrectiva"
                value={subtipoCorrectiva}
                onChange={(e) => setSubtipoCorrectiva(e.target.value)}
                className="campo"
              >
                <Opciones de={SUBTIPOS_CORRECTIVA} vacia="Ninguna / solo intervención verbal" />
              </select>
            </Campo>
          )}

          <Campo texto="Detalle de la intervención o medida adoptada">
            <textarea
              name="medidaInmediata"
              rows={2}
              value={medidaInmediata}
              required={cerrarInmediatamente && !subtipoCorrectiva}
              onChange={(e) => setMedidaInmediata(e.target.value)}
              placeholder="Ej.: Se conversó con el estudiante, guardó el accesorio y asumió compromiso de puntualidad."
              className="campo"
            />
          </Campo>

          <div className="grid gap-3 sm:grid-cols-2 sm:items-center">
            <label className="flex min-h-10 items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                name="comunicadoFamilia"
                checked={comunicadoFamilia}
                onChange={(e) => setComunicadoFamilia(e.target.checked)}
                className="size-4.5 accent-marca"
              />
              <span>Se comunicó la situación a la familia (9.1.a)</span>
            </label>
            {comunicadoFamilia && (
              <select
                name="medioComunicacion"
                aria-label="Medio de comunicación con la familia"
                defaultValue="Teléfono"
                className="campo text-sm"
              >
                <Opciones de={MEDIOS} />
              </select>
            )}
          </div>

          {puedeCerrarEnUnPaso && (
            <label className="flex min-h-11 items-center gap-3 rounded-lg border border-emerald-300 bg-emerald-50/80 px-3 py-2.5 text-sm font-medium text-emerald-950">
              <input
                type="checkbox"
                name="cerrarInmediatamente"
                checked={cerrarInmediatamente}
                onChange={(e) => setCerrarInmediatamente(e.target.checked)}
                className="size-5 shrink-0 accent-emerald-700"
              />
              <span>
                Ya quedó resuelta con esta medida: registrar y cerrar la falta leve en un solo paso
              </span>
            </label>
          )}
        </section>
      )}
    </div>
  );
}
