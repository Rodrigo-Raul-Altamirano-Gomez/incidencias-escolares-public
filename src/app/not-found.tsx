import Link from "next/link";

export default function NoEncontrado() {
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">No encontrado</h1>
      <p className="mt-2 text-slate-700">
        La página no existe o no tienes acceso a ella.
      </p>
      <Link href="/" className="mt-6 inline-block text-marca underline">
        Volver al inicio
      </Link>
    </main>
  );
}
