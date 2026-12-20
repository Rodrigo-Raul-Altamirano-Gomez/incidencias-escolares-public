import { and, eq, inArray } from "drizzle-orm";
import { registrar } from "@/bitacora";
import { db } from "@/db";
import { matricula, persona, usuario } from "@/db/esquema";
import { ErrorDeUsuario } from "@/errores";
import { cerrarAcceso } from "@/modulos/usuarios";
import type { Usuario } from "@/permisos";
import { aula, FUNCIONES, normalizar } from "@/textos";
import type { Clase, FilaLeida } from "./lectura";

type Funcion = Usuario["funcion"];
type Persona = typeof persona.$inferSelect;

export type Opciones = {
  clase: Clase;
  anio: number;
  /** Sección para las filas de matrícula que no la traen. */
  aulaPorDefecto?: { grado: number; seccion: string };
  /** Cargo normalizado → función. Los que no están quedan sin acceso. */
  funciones: Record<string, Funcion | undefined>;
};

export type Fila = FilaLeida & {
  estado: "nueva" | "cambia" | "igual" | "problema";
  personaId?: number;
  cambios: string[];
  aviso?: string;
};

const CAMPOS_PERSONA = {
  nombre: "nombre",
  dni: "DNI",
  telefono: "celular",
  cargo: "cargo",
  apoderadoNombre: "apoderado",
  apoderadoTelefono: "celular del apoderado",
} as const;

async function existentes(clase: Clase, anio: number) {
  const tipo = clase === "matricula" ? "estudiante" : "trabajador";
  const [personas, matriculas, usuarios] = await Promise.all([
    db.select().from(persona),
    db
      .select()
      .from(matricula)
      .where(and(eq(matricula.anio, anio), matricula.activa)),
    db.select().from(usuario),
  ]);
  return {
    tipo,
    porDni: new Map(personas.flatMap((p) => (p.dni ? [[p.dni, p] as const] : []))),
    porNombre: Map.groupBy(
      personas.filter((p) => p.tipo === tipo),
      (p) => normalizar(p.nombre),
    ),
    personas,
    matriculas: new Map(matriculas.map((m) => [m.personaId, m])),
    usuarios: new Map(usuarios.map((u) => [u.personaId, u])),
    correos: new Map(usuarios.map((u) => [u.correo, u])),
  };
}

/** Se fue del colegio, perdió el acceso y ahora vuelve a estar en la nómina. */
const regresa = (p: Persona, acceso: Usuario) => !p.activo && !acceso.activo;

/** Compara las filas con lo guardado. No cambia nada. */
export async function revisar(leidas: FilaLeida[], o: Opciones) {
  const e = await existentes(o.clase, o.anio);
  const usadas = new Map<number, number>();

  const filas = leidas.map((leida): Fila => {
    const f: Fila = {
      ...leida,
      ...(o.clase === "matricula" && !leida.grado ? o.aulaPorDefecto : {}),
      estado: "problema",
      cambios: [],
    };
    if (f.problema) return f;
    const falla = (problema: string): Fila => ({ ...f, problema });

    // Primero por DNI; si no, por nombre exacto.
    let p: Persona | undefined = f.dni ? e.porDni.get(f.dni) : undefined;
    if (p && p.tipo !== e.tipo) return falla(`El DNI ya es de ${p.nombre}, que no es ${e.tipo}`);
    if (!p) {
      const iguales = (e.porNombre.get(normalizar(f.nombre)) ?? []).filter(
        (x) => !x.dni || !f.dni,
      );
      if (iguales.length > 1) return falla("Hay varias personas con ese nombre: falta el DNI");
      p = iguales[0];
    }
    if (p) {
      const otra = usadas.get(p.id);
      if (otra) return falla(`Es la misma persona que la fila ${otra}`);
      usadas.set(p.id, f.fila);
      f.personaId = p.id;
      // Un dato vacío en el Excel no borra el que ya se tenía.
      for (const campo of Object.keys(CAMPOS_PERSONA) as (keyof typeof CAMPOS_PERSONA)[])
        if (f[campo] && f[campo] !== p[campo]) f.cambios.push(CAMPOS_PERSONA[campo]);
      if (!p.activo) f.cambios.push("vuelve a estar activo");
    }

    if (o.clase === "matricula") {
      if (!f.grado || !f.seccion) return falla("Falta el grado y la sección");
      const m = p && e.matriculas.get(p.id);
      if (p && (m?.grado !== f.grado || m?.seccion !== f.seccion))
        f.cambios.push(
          m ? `${aula(m.grado, m.seccion)} → ${aula(f.grado, f.seccion)}` : "matrícula",
        );
    } else {
      const funcion = o.funciones[normalizar(f.cargo)];
      const acceso = p && e.usuarios.get(p.id);
      const dueno = f.correo ? e.correos.get(f.correo) : undefined;
      if (dueno && dueno.personaId !== p?.id)
        return falla(`El correo ya lo usa ${dueno.nombre}`);
      if (funcion && !f.correo && !acceso) f.aviso = "Sin correo: no podrá ingresar";
      if (p && acceso && f.correo && f.correo !== acceso.correo) f.cambios.push("correo");
      if (p && !acceso && f.correo && funcion) f.cambios.push("se le da acceso");
      if (p && acceso && regresa(p, acceso)) {
        if (funcion) f.cambios.push(`recupera el acceso como ${FUNCIONES[funcion]}`);
        else f.aviso = "Vuelve, pero su cargo no da acceso";
      }
    }
    return { ...f, estado: !p ? "nueva" : f.cambios.length ? "cambia" : "igual" };
  });

  // Quiénes ya no aparecen. En matrícula, solo de las secciones que trae el archivo.
  const presentes = new Set(filas.flatMap((f) => f.personaId ?? []));
  const aulas = new Set(filas.map((f) => aula(f.grado ?? null, f.seccion ?? null)));
  const ausentes = e.personas
    .filter((p) => p.activo && p.tipo === e.tipo && !presentes.has(p.id))
    .flatMap((p) => {
      const m = e.matriculas.get(p.id);
      if (o.clase === "personal") return [{ id: p.id, nombre: p.nombre, detalle: p.cargo ?? "" }];
      const suya = m && aula(m.grado, m.seccion);
      return suya && aulas.has(suya) ? [{ id: p.id, nombre: p.nombre, detalle: suya }] : [];
    });
  return { filas, ausentes };
}
export type Revision = Awaited<ReturnType<typeof revisar>>;

/** Guarda las filas sin problemas y retira a los ausentes elegidos. */
export async function importar(u: Usuario, leidas: FilaLeida[], o: Opciones, retirar: number[]) {
  const { filas, ausentes } = await revisar(leidas, o);
  const buenas = filas.filter((f) => f.estado === "nueva" || f.estado === "cambia");
  const aRetirar = ausentes.filter((a) => retirar.includes(a.id)).map((a) => a.id);
  if (aRetirar.includes(u.personaId)) throw new ErrorDeUsuario("No puedes desactivarte a ti");
  const e = await existentes(o.clase, o.anio);
  const tipo = o.clase === "matricula" ? "estudiante" : "trabajador";
  const antes: Record<string, unknown>[] = [];

  await db.transaction(async (tx) => {
    const nuevas = buenas.filter((f) => f.estado === "nueva");
    if (nuevas.length) {
      const creadas = await tx
        .insert(persona)
        .values(nuevas.map((f) => ({ ...datosDe(f), nombre: f.nombre, tipo, creadoPor: u.id }) as const))
        .returning({ id: persona.id });
      nuevas.forEach((f, i) => (f.personaId = creadas[i].id));
    }

    for (const f of buenas.filter((b) => b.estado === "cambia")) {
      const p = e.personas.find((x) => x.id === f.personaId)!;
      const m = e.matriculas.get(p.id);
      const { correo, funcion, esComite, esAdmin, activo: conAcceso } = e.usuarios.get(p.id) ?? {};
      antes.push({
        ...p,
        aula: m && aula(m.grado, m.seccion),
        ...(correo && { correo, funcion, esComite, esAdmin, conAcceso }),
      });
      await tx
        .update(persona)
        .set({ ...datosDe(f), activo: true })
        .where(eq(persona.id, p.id));
    }

    if (o.clase === "matricula") {
      const distintas = buenas.filter((f) => {
        const m = e.matriculas.get(f.personaId!);
        return m?.grado !== f.grado || m?.seccion !== f.seccion;
      });
      const ids = [...distintas.map((f) => f.personaId!), ...aRetirar];
      if (ids.length)
        await tx
          .update(matricula)
          .set({ activa: false })
          .where(
            and(inArray(matricula.personaId, ids), eq(matricula.anio, o.anio), matricula.activa),
          );
      if (distintas.length)
        await tx.insert(matricula).values(
          distintas.map((f) => ({
            personaId: f.personaId!,
            anio: o.anio,
            grado: f.grado!,
            seccion: f.seccion!,
          })),
        );
    } else {
      for (const f of buenas) {
        const acceso = e.usuarios.get(f.personaId!);
        const p = e.personas.find((x) => x.id === f.personaId);
        const funcion = o.funciones[normalizar(f.cargo)];
        if (!acceso) {
          if (f.correo && funcion)
            await tx
              .insert(usuario)
              .values({ personaId: f.personaId!, nombre: f.nombre, correo: f.correo, funcion });
          continue;
        }
        // La función solo se ajusta si cambió el cargo, para no deshacer lo hecho a mano.
        const cambioCargo = f.cargo && normalizar(f.cargo) !== normalizar(p?.cargo);
        // Quien regresa empieza como alguien nuevo: no recupera el comité ni la administración.
        const vuelve = p && regresa(p, acceso) && funcion;
        await tx
          .update(usuario)
          .set({
            nombre: f.nombre,
            ...(f.correo && { correo: f.correo }),
            ...(cambioCargo && funcion && { funcion }),
            ...(vuelve && { funcion, activo: true, esComite: false, esAdmin: false }),
          })
          .where(eq(usuario.id, acceso.id));
        if (f.correo && f.correo !== acceso.correo) await cerrarAcceso(tx, acceso.id, true);
      }
      if (aRetirar.length) {
        await tx.update(persona).set({ activo: false }).where(inArray(persona.id, aRetirar));
        for (const id of aRetirar) {
          const acceso = e.usuarios.get(id);
          if (!acceso) continue;
          await tx.update(usuario).set({ activo: false }).where(eq(usuario.id, acceso.id));
          await cerrarAcceso(tx, acceso.id);
        }
      }
    }

    await registrar(
      {
        accion: "importar",
        usuarioId: u.id,
        tabla: o.clase === "matricula" ? "matricula" : "persona",
        detalle: { anio: o.anio, nuevas: nuevas.length, retiradas: aRetirar, antes },
      },
      tx,
    );
  });

  return {
    nuevas: buenas.filter((f) => f.estado === "nueva").length,
    cambiadas: buenas.filter((f) => f.estado === "cambia").length,
    conProblema: filas.filter((f) => f.estado === "problema").length,
    retiradas: aRetirar.length,
  };
}

/** Solo los campos que trae la fila. */
const datosDe = (f: Fila) =>
  Object.fromEntries(
    (Object.keys(CAMPOS_PERSONA) as (keyof typeof CAMPOS_PERSONA)[]).flatMap((c) =>
      f[c] ? [[c, f[c]]] : [],
    ),
  ) as Partial<Record<keyof typeof CAMPOS_PERSONA, string>>;
