"use client";

import { useEffect, useMemo, useState } from "react";
import { buscarPersona } from "@/app/(privado)/acciones";
import { Opciones } from "@/componentes/campos";
import { PAPELES } from "@/textos";

export type Participante = {
  personaId?: number;
  nombre?: string;
  papel: keyof typeof PAPELES;
  detalle?: string;
};

export type AulaActiva = { grado: number; seccion: string };
type Encontrada = { id: number; nombre: string; detalle: string };

const GRADOS_BASE = [1, 2, 3, 4, 5];
const SECCIONES_BASE = ["A", "B", "C", "D", "E"];

/** Elige personas registradas (por salón o nombre) o describe a quien no está en el padrón. */
export function Participantes({
  iniciales = [],
  aulas = [],
}: {
  iniciales?: Participante[];
  aulas?: AulaActiva[];
}) {
  const [lista, setLista] = useState<Participante[]>(iniciales);

  const agregar = (p: Participante) => setLista((actual) => [...actual, p]);
  const cambiar = (i: number, cambios: Partial<Participante>) =>
    setLista((actual) => actual.map((p, n) => (n === i ? { ...p, ...cambios } : p)));

  return (
    <div className="space-y-3">
      <input
        type="hidden"
        name="participantes"
        value={JSON.stringify(
          lista.map(({ personaId, papel, detalle }) => ({
            personaId,
            papel,
            detalle: detalle || undefined,
          })),
        )}
      />

      {lista.length > 0 && (
        <ul className="space-y-2">
          {lista.map((p, i) => (
            <li
              key={`${p.personaId ?? "ext"}-${i}`}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <strong className="text-sm font-semibold text-slate-900">
                  {p.nombre ?? "Persona externa o sin identificar"}
                </strong>
                <button
                  type="button"
                  onClick={() => setLista((actual) => actual.filter((_, n) => n !== i))}
                  className="rounded-md px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                  aria-label={`Quitar a ${p.nombre ?? "la persona externa"}`}
                >
                  Quitar
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  className="campo"
                  aria-label={`Papel de ${p.nombre ?? "persona externa"}`}
                  value={p.papel}
                  onChange={(e) => cambiar(i, { papel: e.target.value as Participante["papel"] })}
                >
                  <Opciones de={PAPELES} />
                </select>
                <input
                  className="campo"
                  aria-label="Detalle"
                  required={!p.personaId}
                  placeholder={
                    p.personaId
                      ? "Observación breve (opcional)"
                      : "¿Quién es? Ej.: estudiante de otro colegio, vecino…"
                  }
                  value={p.detalle ?? ""}
                  onChange={(e) => cambiar(i, { detalle: e.target.value })}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-3">
        <BuscarPersona
          aulas={aulas}
          excluir={lista.flatMap((p) => p.personaId ?? [])}
          alElegir={(e) =>
            agregar({
              personaId: e.id,
              nombre: `${e.nombre}${e.detalle ? ` (${e.detalle})` : ""}`,
              papel: lista.length === 0 ? "presunto_responsable" : "por_confirmar",
            })
          }
          mantenerSalonAbierto
        />
        <div className="mt-2 border-t border-slate-100 pt-2">
          <button
            type="button"
            onClick={() => agregar({ papel: "por_confirmar", detalle: "" })}
            className="enlace text-sm"
          >
            + Agregar persona externa o que aún no figura en el sistema
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Buscador con filtro por tipo (Estudiantes / Personal / Todos) y filtro rápido por Grado y Sección.
 * Al elegir Grado y Sección despliega la nómina completa del salón sin exigir escribir 3 letras.
 */
export function BuscarPersona({
  alElegir,
  excluir = [],
  soloMatriculados = false,
  aulas = [],
  mantenerSalonAbierto = false,
}: {
  alElegir: (persona: Encontrada) => void;
  excluir?: number[];
  /** Solo estudiantes con matrícula activa este año (ej. en puerta). */
  soloMatriculados?: boolean;
  aulas?: AulaActiva[];
  /** Si es true y hay salón elegido, permite seguir marcando alumnos del mismo salón. */
  mantenerSalonAbierto?: boolean;
}) {
  const [tipo, setTipo] = useState<"estudiante" | "trabajador" | "">(
    "estudiante",
  );
  const [grado, setGrado] = useState<string>("");
  const [seccion, setSeccion] = useState<string>("");
  const [busqueda, setBusqueda] = useState("");
  const [encontradas, setEncontradas] = useState<Encontrada[]>();
  const [cargando, setCargando] = useState(false);

  const gradosDisponibles = useMemo(() => {
    const unicos = [...new Set(aulas.map((a) => a.grado))].sort((a, b) => a - b);
    return unicos.length > 0 ? unicos : GRADOS_BASE;
  }, [aulas]);

  const seccionesDisponibles = useMemo(() => {
    const g = Number(grado);
    const filtradas = aulas
      .filter((a) => !g || a.grado === g)
      .map((a) => a.seccion);
    const unicas = [...new Set(filtradas)].sort((a, b) => a.localeCompare(b, "es"));
    return unicas.length > 0 ? unicas : SECCIONES_BASE;
  }, [aulas, grado]);

  const mostrarFiltroAula = soloMatriculados || tipo === "estudiante";
  const porSalon = mostrarFiltroAula && Boolean(grado && seccion);
  const consultaActiva = porSalon || busqueda.trim().length >= 3;

  useEffect(() => {
    if (!consultaActiva) return;
    let vigente = true;
    const espera = setTimeout(
      async () => {
        setCargando(true);
        const r = await buscarPersona(busqueda, {
          soloMatriculados: soloMatriculados || undefined,
          tipo: soloMatriculados ? "estudiante" : tipo || undefined,
          grado: mostrarFiltroAula && grado ? Number(grado) : undefined,
          seccion: mostrarFiltroAula && seccion ? seccion : undefined,
        }).catch(() => []);
        if (vigente) {
          setEncontradas(r);
          setCargando(false);
        }
      },
      porSalon && !busqueda.trim() ? 40 : 250,
    );
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [busqueda, consultaActiva, grado, mostrarFiltroAula, porSalon, seccion, soloMatriculados, tipo]);

  const visibles = (encontradas ?? []).filter((e) => !excluir.includes(e.id));

  return (
    <div className="space-y-2.5">
      {!soloMatriculados && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar padrón por tipo">
          {(
            [
              ["estudiante", "Estudiantes"],
              ["trabajador", "Personal"],
              ["", "Todos"],
            ] as const
          ).map(([valor, etiqueta]) => (
            <button
              key={etiqueta}
              type="button"
              onClick={() => {
                setTipo(valor);
                if (valor !== "estudiante") {
                  setGrado("");
                  setSeccion("");
                }
              }}
              className={`min-h-9 rounded-lg border px-3 text-xs font-medium transition-colors ${
                tipo === valor
                  ? "border-marca bg-marca text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {etiqueta}
            </button>
          ))}
        </div>
      )}

      <div className={`grid gap-2 ${mostrarFiltroAula ? "sm:grid-cols-12" : ""}`}>
        {mostrarFiltroAula && (
          <>
            <div className="sm:col-span-3">
              <select
                aria-label="Filtrar por grado"
                value={grado}
                onChange={(e) => {
                  const nuevoGrado = e.target.value;
                  setGrado(nuevoGrado);
                  if (!nuevoGrado) {
                    setSeccion("");
                    return;
                  }
                  const validas = aulas
                    .filter((a) => a.grado === Number(nuevoGrado))
                    .map((a) => a.seccion);
                  if (validas.length === 1) setSeccion(validas[0]);
                  else if (validas.length > 0 && seccion && !validas.includes(seccion))
                    setSeccion("");
                }}
                className="campo text-sm"
              >
                <option value="">Grado…</option>
                {gradosDisponibles.map((g) => (
                  <option key={g} value={g}>
                    {g}.° sec.
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <select
                aria-label="Filtrar por sección"
                value={seccion}
                onChange={(e) => setSeccion(e.target.value)}
                className="campo text-sm"
              >
                <option value="">Sección…</option>
                {seccionesDisponibles.map((s) => (
                  <option key={s} value={s}>
                    Sección {s}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
        <div className={mostrarFiltroAula ? "sm:col-span-6" : ""}>
          <input
            className="campo text-sm"
            type="search"
            aria-label="Buscar persona por nombre"
            placeholder={
              porSalon
                ? `Filtrar dentro de ${grado}.° ${seccion} (opcional)…`
                : "Escribe al menos 3 letras del apellido o nombre…"
            }
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          />
        </div>
      </div>

      {consultaActiva && (
        <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white">
          {cargando && !encontradas ? (
            <p className="p-3 text-sm text-slate-500">Buscando…</p>
          ) : visibles.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {visibles.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => {
                      alElegir(e);
                      if (!porSalon || !mantenerSalonAbierto) {
                        setBusqueda("");
                        if (!mantenerSalonAbierto) {
                          setGrado("");
                          setSeccion("");
                        }
                        setEncontradas(undefined);
                      }
                    }}
                    className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-marca-suave/50"
                  >
                    <span className="font-medium text-slate-900">{e.nombre}</span>
                    <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      {e.detalle}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            encontradas && (
              <p className="p-3 text-sm text-slate-600">
                {porSalon
                  ? "No quedan más estudiantes por seleccionar en este salón."
                  : "No se encontró a nadie con ese criterio."}
              </p>
            )
          )}
        </div>
      )}
    </div>
  );
}
