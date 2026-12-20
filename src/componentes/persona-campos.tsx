"use client";

import { useState } from "react";
import { Campo, Casilla, Opciones } from "@/componentes/campos";
import { FUNCIONES, MOTIVOS_ANONIMIZAR, TIPOS_PERSONA } from "@/textos";

type Valores = {
  tipo: keyof typeof TIPOS_PERSONA;
  nombre: string;
  dni: string | null;
  telefono: string | null;
  cargo: string | null;
  apoderadoNombre: string | null;
  apoderadoTelefono: string | null;
  activo: boolean;
  grado?: number;
  seccion?: string;
};

export function CamposPersona({ valores: v }: { valores?: Valores }) {
  const [tipo, setTipo] = useState<string>(v?.tipo ?? "estudiante");
  const entrada = (name: keyof Valores, extra = {}) => (
    <input name={name} defaultValue={String(v?.[name] ?? "")} className="campo" {...extra} />
  );
  return (
    <>
      <Campo texto="Tipo">
        <select name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} className="campo">
          <Opciones de={TIPOS_PERSONA} />
        </select>
      </Campo>
      <Campo texto="Apellidos y nombres">{entrada("nombre", { required: true })}</Campo>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo texto="DNI">{entrada("dni", { inputMode: "numeric", maxLength: 8 })}</Campo>
        <Campo texto="Celular">{entrada("telefono", { type: "tel" })}</Campo>
      </div>
      {tipo === "trabajador" && <Campo texto="Cargo">{entrada("cargo")}</Campo>}
      {tipo === "estudiante" && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <Campo texto="Grado este año">
              <select name="grado" defaultValue={v?.grado ?? ""} className="campo">
                <Opciones de={["1", "2", "3", "4", "5"]} vacia="Sin matrícula" />
              </select>
            </Campo>
            <Campo texto="Sección">{entrada("seccion", { maxLength: 1 })}</Campo>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo texto="Nombre del apoderado">{entrada("apoderadoNombre")}</Campo>
            <Campo texto="Celular del apoderado">
              {entrada("apoderadoTelefono", { type: "tel" })}
            </Campo>
          </div>
        </>
      )}
      <Casilla nombre="activo" texto="Sigue en el colegio" marcada={v?.activo ?? true} />
    </>
  );
}

export const CamposAnonimizar = () => (
  <>
    <p>
      Se borran su nombre, DNI, contacto y anotaciones, y los textos y archivos de sus casos. Si en un
      caso participa alguien más, TOE o dirección revisará los textos a mano. Las estadísticas no
      cambian.
    </p>
    <Campo texto="Motivo">
      <select name="motivo" required className="campo">
        <Opciones de={MOTIVOS_ANONIMIZAR} />
      </select>
    </Campo>
  </>
);

type Acceso = {
  correo: string;
  funcion: keyof typeof FUNCIONES;
  esComite: boolean;
  esAdmin: boolean;
  activo: boolean;
};

export function CamposAcceso({ valores: v }: { valores?: Acceso }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo texto="Correo de Google">
          <input name="correo" type="email" required defaultValue={v?.correo} className="campo" />
        </Campo>
        <Campo texto="Función">
          <select name="funcion" required defaultValue={v?.funcion ?? ""} className="campo">
            <Opciones de={FUNCIONES} vacia="Elige…" />
          </select>
        </Campo>
      </div>
      <div className="flex flex-wrap gap-x-6">
        <Casilla nombre="activo" texto="Puede ingresar" marcada={v?.activo ?? true} />
        <Casilla nombre="esComite" texto="Integra el Comité de Gestión del Bienestar" marcada={v?.esComite} />
        <Casilla nombre="esAdmin" texto="Es administrador" marcada={v?.esAdmin} />
      </div>
    </>
  );
}
