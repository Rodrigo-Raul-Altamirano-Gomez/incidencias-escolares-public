import type { Metadata } from "next";
import Link from "next/link";
import { ingresar } from "@/app/acciones";
import { Marca } from "@/componentes/marca";
import { entrarComoPrueba } from "./prueba";

export const metadata: Metadata = { title: "Ingresar" };

// Google devuelve "access_denied" cuando la persona cancela.
const mensaje = (error: string) =>
  error === "access_denied"
    ? "No se completó el ingreso. Inténtalo otra vez."
    : "Ese correo no tiene acceso. Usa el que registraste en el colegio o pide a subdirección que lo agregue.";

export default async function Ingresar({ searchParams }: PageProps<"/ingresar">) {
  const { error } = await searchParams;

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-8">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="bg-marca px-6 py-5 text-white">
          <h1 className="text-white">
            <Marca />
          </h1>
        </div>
        <div className="p-6">
          <p className="text-sm text-slate-700">
            Registro y seguimiento de la convivencia y disciplina escolar conforme al DS N.°
            021-2026-MINEDU.
          </p>

          {typeof error === "string" && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900"
            >
              {mensaje(error)}
            </p>
          )}

          <form action={ingresar} className="mt-5">
            <button className="boton w-full py-3 text-base">Ingresar con Google</button>
          </form>

          {process.env.NODE_ENV === "development" && (
            <form action={entrarComoPrueba} className="mt-5 border-t border-slate-200 pt-4">
              <p className="apagado mb-2">Solo en este equipo: entrar como usuario de prueba</p>
              <div className="flex flex-wrap gap-2">
                {["docente", "auxiliar", "toe", "director", "comite", "directivo", "admin"].map(
                  (q) => (
                    <button key={q} name="quien" value={q} className="boton-2 capitalize">
                      {q}
                    </button>
                  ),
                )}
              </div>
            </form>
          )}

          <p className="mt-5 text-xs text-slate-600">
            Acceso exclusivo para personal autorizado de la institución. Los ingresos y consultas
            quedan registrados en bitácora.{" "}
            <Link href="/privacidad" className="enlace">
              Política de privacidad
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
