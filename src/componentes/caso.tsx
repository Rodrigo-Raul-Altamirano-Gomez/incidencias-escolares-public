import Link from "next/link";
import { cambiarActuacion } from "@/app/(privado)/acciones";
import { Campo, Insignia, InsigniaPlazo, Opciones } from "@/componentes/campos";
import { Formulario } from "@/componentes/formulario";
import type { Actuacion } from "@/modulos/actuaciones";
import { cambiosDe } from "@/modulos/cambios";
import {
  prepararActuacionImpresion,
  type BloqueFirma,
  type ModoImpresion,
  type ParticipanteVisible,
} from "@/modulos/impresion";
import type { Usuario } from "@/permisos";
import { DIAS_DIRIMENCIA_COMITE, diasHabilesEntre, estadoPlazo, plazo24Horas } from "@/plazos";
import {
  ESTADOS,
  ESTADOS_ACTUACION,
  etiquetaActuacion,
  fechaCorta,
  fechaHora,
  GRAVEDADES,
  hoy,
  INSTANCIAS,
  PAPELES,
} from "@/textos";

// Piezas compartidas por los expedientes de incidencia y de atención.

export function EncabezadoImpresion({
  codigo,
  tituloCopia,
}: {
  codigo: string;
  tituloCopia: string | null;
}) {
  return (
    <div className="hidden space-y-1.5 border-b border-slate-300 pb-2.5 print:block">
      <div className="flex items-baseline justify-between gap-4 text-xs text-slate-700">
        <span>Registro de convivencia y disciplina escolar (DS N.° 021-2026-MINEDU)</span>
        <strong className="font-mono text-sm text-slate-900">{codigo}</strong>
      </div>
      {tituloCopia && (
        <p className="rounded border border-slate-400 px-2.5 py-1 text-xs font-medium text-slate-900">
          {tituloCopia}
        </p>
      )}
    </div>
  );
}

/** Indicadores de plazos normativos vigentes en un caso (24 h, dirimencia 3 d, reconsideración 5 d). */
export function PlazosCaso({
  creadoEn,
  sinAtender24h,
  dudaGravedad,
  actuaciones,
}: {
  creadoEn: Date;
  sinAtender24h?: boolean;
  dudaGravedad?: boolean;
  actuaciones: Actuacion[];
}) {
  const chips: { clave: string; texto: string; estado: "vigente" | "por_vencer" | "vencido" }[] = [];

  if (sinAtender24h) {
    const p24 = plazo24Horas(creadoEn);
    chips.push({
      clave: "24h",
      texto: p24.vencido
        ? "Plazo de 24 h para atender/comunicar vencido"
        : `Plazo 24 h · restan ${p24.horasRestantes} h`,
      estado: p24.vencido ? "vencido" : p24.horasRestantes <= 6 ? "por_vencer" : "vigente",
    });
  }

  if (dudaGravedad) {
    const pDir = estadoPlazo(creadoEn, DIAS_DIRIMENCIA_COMITE);
    chips.push({
      clave: "dirimencia",
      texto: `Dirimencia del Comité (3 d) · vence ${fechaCorta(pDir.vence)}`,
      estado: pDir.vencido ? "vencido" : pDir.restantes <= 1 ? "por_vencer" : "vigente",
    });
  }

  const tieneResolucion = actuaciones.some(
    (a) =>
      a.tipo === "reconsideracion" &&
      a.estado === "realizada" &&
      (a.datos as { etapa?: string } | null)?.etapa === "resolucion",
  );
  if (!tieneResolucion) {
    const solicitud = [...actuaciones]
      .reverse()
      .find(
        (a) =>
          a.tipo === "reconsideracion" &&
          (a.datos as { etapa?: string } | null)?.etapa === "presentacion",
      );
    const datosSol = solicitud?.datos as
      | { venceResolucion?: string; fechaLimiteResolucion?: string }
      | null
      | undefined;
    const limite = datosSol?.venceResolucion ?? datosSol?.fechaLimiteResolucion;
    if (limite) {
      const hoyLima = hoy();
      const restantes = diasHabilesEntre(hoyLima, limite);
      chips.push({
        clave: "reconsideracion",
        texto: `Resolver reconsideración (5 d) · vence ${fechaCorta(limite)}`,
        estado: hoyLima > limite ? "vencido" : restantes <= 1 ? "por_vencer" : "vigente",
      });
    }
  }

  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5 print:hidden">
      {chips.map((c) => (
        <InsigniaPlazo key={c.clave} texto={c.texto} estado={c.estado} />
      ))}
    </div>
  );
}

export function ListaParticipantes({
  participantes,
  conPerfil,
}: {
  participantes: ParticipanteVisible[];
  conPerfil: boolean;
}) {
  if (participantes.length === 0)
    return <p className="apagado">Nadie identificado todavía.</p>;
  return (
    <ul className="lista">
      {participantes.map((p) => (
        <li key={p.id} className="space-y-1 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm">
              {p.personaIdVisible && conPerfil ? (
                <Link href={`/personas/${p.personaIdVisible}`} className="enlace">
                  {p.etiqueta}
                </Link>
              ) : (
                <strong className="font-medium text-slate-900">{p.etiqueta}</strong>
              )}
              {p.detalle && <span className="text-slate-600"> ({p.detalle})</span>}
              {p.secundario && <span className="apagado"> · {p.secundario}</span>}
            </span>
            <Insignia tono={p.papel === "afectado" ? "proteccion" : "neutro"}>
              {PAPELES[p.papel]}
            </Insignia>
          </div>
          {p.apoyos.length > 0 && (
            <p className="rounded bg-teal-50/80 px-2 py-1 text-xs text-teal-950 print:hidden">
              <strong>Apoyo / autorización (6.9):</strong> {p.apoyos.join(" · ")}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

export function ListaActuaciones({
  actuaciones,
  editable,
  modo,
  aliasPorPersona,
}: {
  actuaciones: Actuacion[];
  editable: (a: Actuacion) => boolean;
  modo: ModoImpresion;
  aliasPorPersona: ReadonlyMap<number, string>;
}) {
  if (actuaciones.length === 0)
    return <p className="tarjeta apagado">Todavía no se han registrado actuaciones.</p>;

  return (
    <ol className="relative space-y-3 border-l-2 border-slate-200 pl-4 print:space-y-2 print:border-0 print:pl-0">
      {actuaciones.map((a) => {
        const vencida = a.estado === "pendiente" && a.fecha < hoy();
        const vista = prepararActuacionImpresion(a, modo, aliasPorPersona);
        const colorPunto = vencida
          ? "border-red-600 bg-red-600"
          : a.tipo === "medida_sancionadora"
            ? "border-amber-600 bg-amber-500"
            : a.estado === "realizada"
              ? "border-marca bg-marca"
              : "border-slate-400 bg-white";

        return (
          <li key={a.id} className="tarjeta relative space-y-2 p-3.5 print:rounded-lg print:p-3">
            <span
              aria-hidden="true"
              className={`absolute top-4 -left-[23px] size-3 rounded-full border-2 ${colorPunto} print:hidden`}
            />
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <strong className="text-sm font-semibold text-slate-900">
                  {etiquetaActuacion(a.tipo)}
                </strong>
                {vista.persona && <Insignia tono="marca">{vista.persona}</Insignia>}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <Insignia
                  tono={
                    vencida
                      ? "urgente"
                      : a.estado === "realizada"
                        ? "exito"
                        : a.estado === "pendiente"
                          ? "grave"
                          : "neutro"
                  }
                >
                  {vencida ? "Vencida" : ESTADOS_ACTUACION[a.estado]}
                </Insignia>
                <span className="text-slate-600">
                  {fechaCorta(a.fecha)} {a.hora?.slice(0, 5)}
                </span>
              </div>
            </div>

            <p className="text-sm whitespace-pre-line text-slate-800">{a.descripcion}</p>

            {vista.campos.length > 0 && (
              <dl className="grid gap-x-4 gap-y-1 rounded-lg bg-slate-50/90 p-2.5 text-xs sm:grid-cols-2 print:bg-transparent print:p-0">
                {vista.campos.map(([titulo, valor]) => (
                  <div key={titulo} className="whitespace-pre-line">
                    <dt className="inline font-medium text-slate-600">{titulo}: </dt>
                    <dd className="inline text-slate-900">{valor}</dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              {vista.autor ? (
                <p className="apagado text-xs">Registrado por {vista.autor}</p>
              ) : (
                <span />
              )}
              {editable(a) && (
                <details className="w-full sm:w-auto print:hidden">
                  <summary className="enlace text-xs">Actualizar estado o resultado</summary>
                  <Formulario
                    accion={cambiarActuacion.bind(null, a.id)}
                    className="mt-2 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3"
                  >
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Campo texto="Estado">
                        <select name="estado" defaultValue={a.estado} className="campo text-sm">
                          <Opciones de={ESTADOS_ACTUACION} />
                        </select>
                      </Campo>
                      <Campo texto="Fecha">
                        <input
                          type="date"
                          name="fecha"
                          required
                          defaultValue={a.fecha}
                          className="campo text-sm"
                        />
                      </Campo>
                    </div>
                    <Campo texto="Resultado">
                      <textarea
                        name="resultado"
                        rows={2}
                        defaultValue={a.resultado ?? ""}
                        className="campo text-sm"
                      />
                    </Campo>
                  </Formulario>
                </details>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function ListaAdjuntos({
  adjuntos,
}: {
  adjuntos: { id: number; nombre: string; tamano: number }[];
}) {
  if (adjuntos.length === 0) return <p className="apagado text-xs">Sin archivos adjuntos.</p>;
  return (
    <ul className="lista">
      {adjuntos.map((a) => (
        <li key={a.id} className="flex items-center justify-between gap-2 p-3 text-sm">
          <a href={`/adjuntos/${a.id}`} target="_blank" className="enlace wrap-anywhere">
            {a.nombre}
          </a>
          <span className="apagado shrink-0 text-xs">
            {Math.max(1, Math.round(a.tamano / 1024))} KB
          </span>
        </li>
      ))}
    </ul>
  );
}

export function BloqueFirmas({ firmas }: { firmas: BloqueFirma[] }) {
  return (
    <section aria-label="Firmas de conformidad" className="bloque-firmas hidden pt-6 print:block">
      <p className="mb-3 text-xs text-slate-600">
        Constancia de registro y comunicación conforme al numeral 8.2 de los Lineamientos aprobados
        por DS N.° 021-2026-MINEDU. Si alguna parte se negara o no pudiera firmar, dejar constancia
        en observaciones.
      </p>
      <div className="grid grid-cols-2 gap-6">
        {firmas.map((f) => (
          <div key={f.titulo} className="rounded border border-slate-400 p-3 pt-12 text-xs">
            <div className="border-t border-slate-400 pt-1.5">
              <p className="font-semibold text-slate-900">{f.titulo}</p>
              <p className="text-slate-600">{f.subtitulo}</p>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 border-b border-dotted border-slate-400 pb-4 text-xs text-slate-600">
        Observaciones / constancia de entrega de copia:
      </p>
    </section>
  );
}

type Detalle = {
  motivo?: string;
  antes?: Record<string, unknown>;
  ahora?: Record<string, unknown>;
};
const VALORES: Record<string, string> = {
  ...GRAVEDADES,
  ...ESTADOS,
  ...INSTANCIAS,
  abierta: "Abierta",
};
const NOMBRES: Record<string, string> = {
  tipo: "Tipo",
  tipos: "Tipos",
  gravedad: "Gravedad",
  urgente: "Urgente",
  dudaGravedad: "Duda de gravedad",
  relato: "Relato",
  fecha: "Fecha",
  hora: "Hora",
  fechaAproximada: "Fecha aproximada",
  lugar: "Lugar",
  estado: "Estado",
  aCargo: "A cargo de",
  motivoCierre: "Motivo de cierre",
  resultado: "Resultado",
};

/** Cambios de un caso, con lo que decía antes. Solo para quien ve el caso completo. */
export async function Historia({
  u,
  tabla,
  id,
}: {
  u: Usuario;
  tabla: "incidencia" | "atencion";
  id: number;
}) {
  const cambios = await cambiosDe(u, tabla, id);
  if (cambios.length === 0) return null;

  return (
    <section className="space-y-2 print:hidden">
      <h2>Historial de modificaciones</h2>
      <ul className="lista">
        {cambios.map((c) => {
          const { motivo, antes = {} } = (c.detalle ?? {}) as Detalle;
          const participantes = antes.participantes as
            | { nombre?: string; detalle?: string; papel: keyof typeof PAPELES }[]
            | undefined;
          return (
            <li key={c.id} className="p-3 text-sm">
              <p>
                {motivo}{" "}
                <span className="apagado text-xs">
                  · {c.nombre} · {fechaHora(c.fecha)}
                </span>
              </p>
              {Object.keys(antes).length > 0 && (
                <details className="mt-1">
                  <summary className="enlace text-xs">Ver versión anterior</summary>
                  <dl className="mt-1.5 space-y-0.5 rounded bg-slate-50 p-2 text-xs">
                    {Object.entries(antes).map(([campo, valor]) =>
                      NOMBRES[campo] && valor !== null && valor !== "" ? (
                        <div key={campo}>
                          <dt className="inline font-medium text-slate-600">{NOMBRES[campo]}: </dt>
                          <dd className="inline whitespace-pre-line">
                            {typeof valor === "boolean"
                              ? valor
                                ? "Sí"
                                : "No"
                              : Array.isArray(valor)
                                ? valor.join(" · ")
                                : (VALORES[String(valor)] ?? String(valor))}
                          </dd>
                        </div>
                      ) : null,
                    )}
                    {participantes?.map((p, i) => (
                      <div key={i}>
                        <dt className="inline font-medium text-slate-600">{PAPELES[p.papel]}: </dt>
                        <dd className="inline">{p.nombre ?? p.detalle}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
