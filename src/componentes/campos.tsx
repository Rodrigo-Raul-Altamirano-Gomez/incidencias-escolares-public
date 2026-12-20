import Link from "next/link";
import type { ReactNode } from "react";
import { ESTADOS, GRAVEDADES } from "@/textos";

export function Campo({
  texto,
  ayuda,
  children,
}: {
  texto: string;
  ayuda?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-800">{texto}</span>
      {children}
      {ayuda && <span className="apagado mt-1 block">{ayuda}</span>}
    </label>
  );
}

type Opciones = Readonly<Record<string, string>> | readonly string[];

export function Opciones({ de, vacia }: { de: Opciones; vacia?: string }) {
  const pares = Array.isArray(de) ? de.map((v) => [v, v]) : Object.entries(de);
  return (
    <>
      {vacia !== undefined && <option value="">{vacia}</option>}
      {pares.map(([valor, texto]) => (
        <option key={valor} value={valor}>
          {texto}
        </option>
      ))}
    </>
  );
}

export function Casilla({
  nombre,
  texto,
  marcada,
}: {
  nombre: string;
  texto: string;
  marcada?: boolean;
}) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-sm text-slate-800">
      <input
        type="checkbox"
        name={nombre}
        defaultChecked={marcada}
        className="size-5 shrink-0 accent-marca"
      />
      <span>{texto}</span>
    </label>
  );
}

const TONOS = {
  neutro: "border-slate-200 bg-slate-100 text-slate-700",
  leve: "border-slate-300 bg-slate-100 text-slate-800",
  grave: "border-amber-300 bg-amber-50 text-amber-950",
  muy_grave: "border-red-300 bg-red-50 text-red-950",
  urgente: "border-red-400 bg-red-100 text-red-950",
  duda: "border-indigo-300 bg-indigo-50 text-indigo-950",
  proteccion: "border-teal-300 bg-teal-50 text-teal-950",
  exito: "border-emerald-300 bg-emerald-50 text-emerald-950",
  marca: "border-marca/25 bg-marca-suave text-marca",
} as const;

export type TonoInsignia = keyof typeof TONOS;

export function Insignia({
  tono = "neutro",
  children,
}: {
  tono?: TonoInsignia;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TONOS[tono]}`}
    >
      {children}
    </span>
  );
}

export const Gravedad = ({
  valor,
  urgente,
  dudaGravedad,
  ambito,
}: {
  valor: keyof typeof GRAVEDADES;
  urgente?: boolean;
  dudaGravedad?: boolean;
  ambito?: "disciplina" | "proteccion";
}) => (
  <span className="inline-flex flex-wrap items-center gap-1.5">
    <Insignia tono={valor}>{GRAVEDADES[valor]}</Insignia>
    {urgente && (
      <Insignia tono="urgente">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-red-700" />
        Urgente
      </Insignia>
    )}
    {ambito === "proteccion" && <Insignia tono="proteccion">Protección</Insignia>}
    {dudaGravedad && <Insignia tono="duda">Duda de gravedad</Insignia>}
  </span>
);

const TONO_ESTADO: Record<keyof typeof ESTADOS, TonoInsignia> = {
  registrada: "neutro",
  en_atencion: "marca",
  cerrada: "exito",
  anulada: "neutro",
};

export const InsigniaEstado = ({ estado }: { estado: keyof typeof ESTADOS }) => (
  <Insignia tono={TONO_ESTADO[estado]}>{ESTADOS[estado]}</Insignia>
);

export const InsigniaPlazo = ({
  texto,
  estado,
}: {
  texto: string;
  estado: "vigente" | "por_vencer" | "vencido";
}) => (
  <Insignia
    tono={estado === "vencido" ? "urgente" : estado === "por_vencer" ? "grave" : "marca"}
  >
    {texto}
  </Insignia>
);

export const Vacio = ({ children }: { children: ReactNode }) => (
  <div className="tarjeta text-center text-slate-600">{children}</div>
);

/** Pestañas que cambian la vista de una página: [enlace, texto, número opcional]. */
export function Pestanas({
  etiqueta,
  actual,
  opciones,
}: {
  etiqueta: string;
  actual: string;
  opciones: [href: string, texto: string, cuantas?: number][];
}) {
  return (
    <nav
      className="flex overflow-x-auto border-b border-slate-200"
      aria-label={etiqueta}
    >
      {opciones.map(([href, texto, cuantas]) => (
        <Link
          key={href}
          href={href}
          aria-current={href === actual ? "page" : undefined}
          className="flex min-h-11 items-center gap-1.5 border-b-3 border-transparent px-3 text-sm text-slate-600 whitespace-nowrap transition-colors hover:text-slate-900 aria-[current]:border-marca aria-[current]:font-semibold aria-[current]:text-marca"
        >
          {texto}
          {cuantas !== undefined && cuantas > 0 && (
            <span className="rounded-full bg-marca px-2 py-0.5 text-xs font-semibold text-white">
              {cuantas}
            </span>
          )}
        </Link>
      ))}
    </nav>
  );
}
