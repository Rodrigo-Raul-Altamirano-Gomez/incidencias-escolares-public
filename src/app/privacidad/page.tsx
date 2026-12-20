import type { Metadata } from "next";
import Link from "next/link";

// Contenido mínimo: Ley 29733, artículo 18. El colegio debe aprobar este texto.

export const metadata: Metadata = { title: "Política de privacidad" };

export default function Privacidad() {
  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-8">
      <h1>Política de privacidad</h1>
      <p>
        La I. E. Ejemplo, de Ciudad, es responsable de los datos personales de
        este sistema, según la Ley 29733, Ley de Protección de Datos Personales.
      </p>
      <section className="space-y-2">
        <h2>Qué datos se guardan</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            De estudiantes: nombre, DNI, celular, grado y sección, asistencia, y el nombre y celular
            de su apoderado.
          </li>
          <li>De trabajadores: nombre, DNI, celular, cargo y correo.</li>
          <li>
            De los casos: lo ocurrido, quiénes participaron, lo que hizo el colegio y los archivos
            adjuntos.
          </li>
          <li>De quienes usan el sistema: sus ingresos, consultas y cambios.</li>
        </ul>
      </section>
      <section className="space-y-2">
        <h2>Para qué se usan</h2>
        <p>
          Para registrar y atender las incidencias escolares, proteger a los estudiantes y dar
          seguimiento a cada caso. El sistema no toma decisiones por sí solo ni usa los datos para
          otros fines.
        </p>
      </section>
      <section className="space-y-2">
        <h2>Quién puede verlos</h2>
        <p>
          Solo el personal autorizado del colegio, según su función. Pueden entregarse a
          autoridades como la Fiscalía o la Policía cuando la ley lo exige. Se guardan en servidores
          de Render, Neon y GitHub ubicados en Estados Unidos, con conexión cifrada.
        </p>
      </section>
      <section className="space-y-2">
        <h2>Cuánto tiempo se conservan</h2>
        <p>
          Hasta 5 años después de que el estudiante deja el colegio. Después se elimina todo lo que
          permita identificarlo.
        </p>
      </section>
      <section className="space-y-2">
        <h2>Tus derechos</h2>
        <p>
          Puedes pedir que te informemos qué datos tuyos o de tu hijo tenemos, que los corrijamos o
          que los cancelemos. Presenta una solicitud en la dirección del colegio con tu DNI. La
          respuesta tarda como máximo 20 días hábiles para el acceso y 10 para la corrección o
          cancelación. Si no estás conforme, puedes acudir a la Autoridad Nacional de Protección de
          Datos Personales.
        </p>
      </section>
      <Link href="/ingresar" className="enlace">
        Ir al ingreso
      </Link>
    </main>
  );
}
