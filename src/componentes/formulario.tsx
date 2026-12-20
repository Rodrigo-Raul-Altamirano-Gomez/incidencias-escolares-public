"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import type { Resultado } from "@/formularios";

type Props = {
  accion: (datos: FormData) => Promise<Resultado>;
  children?: ReactNode;
  boton?: string;
  /** Botón de menor importancia. */
  secundario?: boolean;
  /** Pregunta antes de enviar. */
  confirmar?: string;
  /** Deja el formulario en blanco al guardar. */
  limpiar?: boolean;
  className?: string;
};

/**
 * Formulario de toda la aplicación: bloquea el doble envío, muestra el resultado y,
 * si falla la conexión, conserva lo escrito.
 */
export function Formulario({
  accion,
  children,
  boton = "Guardar",
  secundario,
  confirmar,
  limpiar,
  className = "space-y-4",
}: Props) {
  const [enviando, iniciar] = useTransition();
  const [resultado, setResultado] = useState<Resultado>({});

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulario = e.currentTarget;
    if (confirmar && !window.confirm(confirmar)) return;
    setResultado({});
    iniciar(async () => {
      try {
        const r = (await accion(await reducirFotos(new FormData(formulario)))) ?? {};
        setResultado(r);
        if (r.ok && limpiar) formulario.reset();
      } catch (error) {
        unstable_rethrow(error);
        setResultado({
          error:
            "No se pudo guardar. Revisa tu conexión e inténtalo otra vez: lo que escribiste sigue aquí.",
        });
      }
    });
  }

  return (
    <form onSubmit={enviar} className={className}>
      {children}
      <div>
        <button disabled={enviando} className={secundario ? "boton-2" : "boton"}>
          {enviando ? "Guardando…" : boton}
        </button>
        {resultado.error && (
          <p role="alert" className="mt-2 rounded-lg bg-red-50 p-3 text-red-900">
            {resultado.error}
          </p>
        )}
        {resultado.ok && (
          <p role="status" className="mt-2 text-green-800">
            {resultado.ok}
          </p>
        )}
      </div>
    </form>
  );
}

/** Las fotos de celular pesan mucho: se reducen a 1600 px, lo que también quita su ubicación. */
async function reducirFotos(datos: FormData) {
  const listo = new FormData();
  for (const [campo, valor] of datos.entries())
    listo.append(
      campo,
      valor instanceof File && /^image\/(jpeg|png|webp)$/.test(valor.type)
        ? await reducir(valor)
        : valor,
    );
  return listo;
}

async function reducir(foto: File): Promise<File> {
  try {
    const imagen = await createImageBitmap(foto);
    const escala = Math.min(1, 1600 / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.round(imagen.width * escala);
    lienzo.height = Math.round(imagen.height * escala);
    lienzo.getContext("2d")!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    const blob = await new Promise<Blob | null>((r) => lienzo.toBlob(r, "image/jpeg", 0.8));
    return blob ? new File([blob], foto.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" }) : foto;
  } catch {
    return foto;
  }
}
