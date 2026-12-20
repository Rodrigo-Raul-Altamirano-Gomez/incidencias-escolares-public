import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, test } from "vitest";
import { db } from "@/db";
import { asistencia, matricula, tipoIncidencia } from "@/db/esquema";
import { crearActuacion, datosActuacion } from "@/modulos/actuaciones";
import { abrirAtencion } from "@/modulos/atenciones";
import {
  resumenConductaDe,
  sugerirMedidas,
  sugerirMedidasParaEstudiante,
} from "@/modulos/conducta";
import {
  estudiantesDelCaso,
  firmasDeCaso,
  leerModoImpresion,
  prepararActuacionImpresion,
  prepararParticipantesImpresion,
  tituloCopiaImpresion,
  type ParticipanteImpresion,
} from "@/modulos/impresion";
import { crearIncidencia, datosIncidencia } from "@/modulos/incidencias";
import { anotar } from "@/modulos/personas";
import { hoy } from "@/textos";
import { crearEstudiante, crearUsuario, vaciar } from "./datos";

describe("sugerencia orientativa de medidas (Anexo A.4 del ERS)", () => {
  test("en casos de protección nunca sugiere medidas correctivas ni sanciones", () => {
    const leve = sugerirMedidas({ gravedad: "leve", ambito: "proteccion" });
    expect(leve.nota).toMatch(/no comete falta/i);
    expect(leve.sugerencias.map((s) => s.tipoActuacion)).toEqual([
      "medida_proteccion",
      "acompanamiento",
    ]);

    const grave = sugerirMedidas({ gravedad: "muy_grave", ambito: "proteccion" });
    expect(grave.sugerencias.map((s) => s.tipoActuacion)).toContain("derivacion");
    expect(
      grave.sugerencias.some((s) =>
        ["medida_correctiva", "medida_sancionadora"].includes(s.tipoActuacion),
      ),
    ).toBe(false);
  });

  test("sugiere medidas graduadas según gravedad, reincidencia y suspensiones previas", () => {
    // 1. Falta leve sin antecedentes: medida correctiva prioritaria + aviso a familia.
    const leve = sugerirMedidas({ gravedad: "leve", ambito: "disciplina" });
    expect(leve.sugerencias[0]).toMatchObject({
      tipoActuacion: "medida_correctiva",
      subtipo: "amonestacion_verbal",
      prioritaria: true,
    });

    // 2. 3 faltas leves en el bimestre: prioriza evaluar suspensión temporal (8.3.2.a).
    const tresBim = sugerirMedidas({
      gravedad: "leve",
      ambito: "disciplina",
      historial: { levesBimestre: 3, levesAnio: 3 },
    });
    expect(tresBim.sugerencias[0]).toMatchObject({
      tipoActuacion: "medida_sancionadora",
      subtipo: "suspension_temporal",
      prioritaria: true,
    });

    // 3. 3+ leves en el año con comunicación previa (en distintos bimestres): reincidencia 7.3.1.b.
    const tresAnio = sugerirMedidas({
      gravedad: "leve",
      ambito: "disciplina",
      historial: { levesBimestre: 1, levesAnio: 3, levesComunicadasAnio: 2 },
    });
    expect(tresAnio.sugerencias[0].sustento).toMatch(/7\.3\.1\.b/);

    // 4. Falta grave (o > 3 tardanzas en el bimestre): reunión de compromiso, suspensión y correctiva.
    const porTardanzas = sugerirMedidas({
      gravedad: "leve",
      ambito: "disciplina",
      historial: { tardanzasBimestre: 4 },
    });
    expect(porTardanzas.sugerencias.map((s) => s.tipoActuacion)).toEqual([
      "reunion_compromiso",
      "medida_sancionadora",
      "medida_correctiva",
      "acompanamiento",
    ]);

    // 5. Con 2 suspensiones acumuladas en el año: prioriza evaluar matrícula condicional (8.3.2.b).
    const dosSusp = sugerirMedidas({
      gravedad: "grave",
      ambito: "disciplina",
      historial: { suspensionesAnio: 2 },
    });
    expect(dosSusp.sugerencias[0]).toMatchObject({
      tipoActuacion: "medida_sancionadora",
      subtipo: "matricula_condicional",
      prioritaria: true,
    });

    // 6. Con 3 suspensiones o falta muy grave con presunta infracción penal.
    const muyGravePenal = sugerirMedidas({
      gravedad: "muy_grave",
      ambito: "disciplina",
      infraccionPenal: true,
      historial: { suspensionesAnio: 3 },
    });
    expect(muyGravePenal.sugerencias[0]).toMatchObject({
      tipoActuacion: "medida_sancionadora",
      subtipo: "separacion_definitiva",
    });
    expect(muyGravePenal.sugerencias.some((s) => s.tipoActuacion === "derivacion")).toBe(true);
  });
});

describe("resumen bimestral y anual de conducta (5.7 y RN-15)", () => {
  beforeEach(async () => {
    await vaciar();
  });

  test("resume por bimestre y total anual excluyendo protección, roles no responsables y justificadas", async () => {
    const anio = Number(hoy().slice(0, 4));
    const auxiliar = await crearUsuario({ funcion: "auxiliar" });
    const docente = await crearUsuario();
    const toe = await crearUsuario({ funcion: "toe" });
    const director = await crearUsuario({ funcion: "director" });
    const ana = await crearEstudiante("ANA", 3, "B");
    const luis = await crearEstudiante("LUIS", 3, "B");

    const [matAna] = await db.select().from(matricula).where(eq(matricula.personaId, ana.id));
    await db.insert(asistencia).values([
      {
        matriculaId: matAna.id,
        fecha: `${anio}-04-03`,
        estado: "tardanza",
        justificada: false,
        creadoPor: auxiliar.id,
      },
      {
        matriculaId: matAna.id,
        fecha: `${anio}-04-04`,
        estado: "tardanza",
        justificada: true,
        creadoPor: auxiliar.id,
      },
      {
        matriculaId: matAna.id,
        fecha: `${anio}-06-10`,
        estado: "ausente",
        justificada: false,
        creadoPor: auxiliar.id,
      },
    ]);

    const tipos = await db.select().from(tipoIncidencia);
    const uniforme = tipos.find((t) => t.codigoNorma === "6.7")!;
    const agresion = tipos.find((t) => t.codigoNorma === "7.3.1.e")!;
    const riesgo = tipos.find((t) => t.ambito === "proteccion" && t.gravedad === "grave")!;

    // I Bimestre: falta leve de Ana con medida correctiva y aviso a familia + caso de protección + Ana como afectada.
    await crearIncidencia(
      docente,
      datosIncidencia.parse({
        tipoIds: JSON.stringify([uniforme.id]),
        gravedad: "leve",
        fecha: `${anio}-04-12`,
        relato: "Accesorios no permitidos",
        participantes: JSON.stringify([{ personaId: ana.id, papel: "presunto_responsable" }]),
        medidaInmediata: "Conversación y retiro del accesorio",
        subtipoCorrectiva: "amonestacion_verbal",
        comunicadoFamilia: "on",
        cerrarInmediatamente: "on",
      }),
    );
    await crearIncidencia(
      toe,
      datosIncidencia.parse({
        tipoIds: JSON.stringify([riesgo.id]),
        gravedad: "grave",
        fecha: `${anio}-04-15`,
        relato: "Seguimiento socioemocional",
        participantes: JSON.stringify([{ personaId: ana.id, papel: "presunto_responsable" }]),
      }),
    );
    await crearIncidencia(
      docente,
      datosIncidencia.parse({
        tipoIds: JSON.stringify([agresion.id]),
        gravedad: "grave",
        fecha: `${anio}-04-18`,
        relato: "Luis empujó a Ana",
        participantes: JSON.stringify([
          { personaId: luis.id, papel: "presunto_responsable" },
          { personaId: ana.id, papel: "afectado" },
        ]),
      }),
    );

    // II Bimestre: falta grave de Ana con suspensión de 2 días hábiles + reconocimiento positivo.
    const incGrave = await crearIncidencia(
      docente,
      datosIncidencia.parse({
        tipoIds: JSON.stringify([agresion.id]),
        gravedad: "grave",
        fecha: `${anio}-06-15`,
        relato: "Agresión verbal",
        participantes: JSON.stringify([
          { personaId: ana.id, papel: "presunto_responsable" },
          { personaId: luis.id, papel: "afectado" },
        ]),
      }),
    );
    const ate = await abrirAtencion(toe, [incGrave], "grave");
    await crearActuacion(
      director,
      { atencionId: ate },
      datosActuacion.parse({
        tipo: "medida_sancionadora",
        subtipo: "suspension_temporal",
        personaId: ana.id,
        diasHabiles: "2",
        fechaInicio: `${anio}-06-17`,
        sinDescargoMotivo: "Descargo en acta",
        estado: "realizada",
        fecha: `${anio}-06-16`,
        descripcion: "Suspensión de 2 días hábiles",
      }),
    );
    await anotar(toe, ana.id, {
      clase: "reconocimiento",
      fecha: `${anio}-06-25`,
      texto: "Representó al salón en debate escolar",
    });

    const resumen = await resumenConductaDe(toe, ana.id, anio);
    expect(resumen.bimestres).toHaveLength(4);
    expect(resumen.bimestres[0]).toMatchObject({
      numero: 1,
      tardanzasInjustificadas: 1,
      faltasInjustificadas: 0,
      leves: 1,
      levesComunicadas: 1,
      graves: 0,
      muyGraves: 0,
      medidasCorrectivas: 1,
      suspensiones: 0,
    });
    expect(resumen.bimestres[1]).toMatchObject({
      numero: 2,
      tardanzasInjustificadas: 0,
      faltasInjustificadas: 1,
      leves: 0,
      graves: 1,
      suspensiones: 1,
      diasSuspendido: 2,
      reconocimientos: 1,
    });
    expect(resumen.anual).toMatchObject({
      tardanzasInjustificadas: 1,
      faltasInjustificadas: 1,
      leves: 1,
      levesComunicadas: 1,
      graves: 1,
      muyGraves: 0,
      medidasCorrectivas: 1,
      suspensiones: 1,
      diasSuspendido: 2,
      matriculaCondicional: false,
      separacionDefinitiva: false,
      reconocimientos: 1,
    });

    const sugerida = await sugerirMedidasParaEstudiante(director, {
      personaId: ana.id,
      gravedad: "grave",
      ambito: "disciplina",
      fechaRef: `${anio}-06-20`,
    });
    expect(sugerida.sugerencias[0].tipoActuacion).toBe("reunion_compromiso");
  });
});

describe("impresión A4 con firmas y resguardo selectivo (num. 8.2, RF-20)", () => {
  const participantes: ParticipanteImpresion[] = [
    {
      id: 1,
      personaId: 10,
      papel: "presunto_responsable",
      detalle: "delegada",
      grado: 3,
      seccion: "B",
      nombre: "QUISPE Ana",
      tipo: "estudiante",
      cargo: null,
      anonimizadaEn: null,
      apoyos: ["Evaluación oral"],
    },
    {
      id: 2,
      personaId: 20,
      papel: "afectado",
      detalle: "del turno mañana",
      grado: 3,
      seccion: "C",
      nombre: "ROJAS Luis",
      tipo: "estudiante",
      cargo: null,
      anonimizadaEn: null,
    },
    {
      id: 3,
      personaId: 30,
      papel: "testigo",
      detalle: null,
      grado: null,
      seccion: null,
      nombre: "MENDOZA Carla",
      tipo: "trabajador",
      cargo: "Tutora",
      anonimizadaEn: null,
    },
    {
      id: 4,
      personaId: null,
      papel: "otro",
      detalle: "Primo de otro colegio",
      grado: 4,
      seccion: "A",
      nombre: null,
      tipo: null,
      cargo: null,
      anonimizadaEn: null,
    },
  ];

  test("valida el parámetro de modo y lista únicamente a los estudiantes identificables", () => {
    expect(estudiantesDelCaso(participantes)).toEqual([
      { personaId: 10, nombre: "QUISPE Ana", aula: "3.° B" },
      { personaId: 20, nombre: "ROJAS Luis", aula: "3.° C" },
    ]);
    expect(leerModoImpresion("para-10", true, participantes)).toEqual({ estudianteId: 10 });
    expect(leerModoImpresion("para-10", false, participantes)).toBe("ninguno");
    // Un trabajador o un id ajeno no se aceptan como destinatario de copia para apoderado.
    expect(leerModoImpresion("para-30", true, participantes)).toBe("ninguno");
    expect(leerModoImpresion("para-999", true, participantes)).toBe("ninguno");
    expect(leerModoImpresion("1", true, participantes)).toBe("todos");
    expect(leerModoImpresion("todos", true, participantes)).toBe("todos");
  });

  test("en copia para apoderado conserva al estudiante elegido y al personal, pero reserva a otros menores", () => {
    const modo = { estudianteId: 10 } as const;
    expect(tituloCopiaImpresion(modo, participantes)).toMatch(/QUISPE Ana \(3\.° B\)/);

    const { lista, aliasPorPersona } = prepararParticipantesImpresion(participantes, modo);
    expect(lista.map((p) => [p.etiqueta, p.detalle, p.secundario, p.oculto])).toEqual([
      ["QUISPE Ana", "delegada", "3.° B", false],
      ["Estudiante reservado 1", null, null, true],
      ["MENDOZA Carla", null, "Tutora", false],
      ["Estudiante reservado 2", null, null, true],
    ]);

    // Una actuación de Ana conserva a su familiar y asistentes; una de Luis los oculta y usa su alias.
    const actAna = prepararActuacionImpresion(
      {
        tipo: "reunion_compromiso",
        personaId: 10,
        personaNombre: "QUISPE Ana",
        comunicadoFamilia: true,
        medio: "En persona",
        responsable: "TOE",
        asistentes: "Sra. Elena (madre de Ana)",
        entidad: null,
        documento: null,
        resultado: "Firmó compromiso",
        autor: "Coordinador TOE",
        datos: { familiar: "Elena Quispe", parentesco: "Madre", acuerdos: "Llegar puntual" },
      },
      modo,
      aliasPorPersona,
    );
    expect(actAna.persona).toBe("QUISPE Ana");
    expect(actAna.autor).toBe("Coordinador TOE");
    expect(JSON.stringify(actAna.campos)).toMatch(/Elena Quispe/);
    expect(JSON.stringify(actAna.campos)).toMatch(/Sra\. Elena/);

    const actLuis = prepararActuacionImpresion(
      {
        tipo: "comunicacion_familia",
        personaId: 20,
        personaNombre: "ROJAS Luis",
        comunicadoFamilia: true,
        medio: "Teléfono",
        responsable: "TOE",
        asistentes: "Sr. Pedro Rojas",
        entidad: null,
        documento: null,
        resultado: null,
        autor: "Coordinador TOE",
        datos: { familiar: "Pedro Rojas", parentesco: "Padre", acuerdos: "Reserva de Luis" },
      },
      modo,
      aliasPorPersona,
    );
    expect(actLuis.persona).toBe("Estudiante reservado 1");
    expect(JSON.stringify(actLuis.campos)).not.toMatch(/Pedro Rojas|Reserva de Luis/);
  });

  test("en modo ocultar todos reserva a todas las personas y arma los 4 bloques de firma", () => {
    const { lista } = prepararParticipantesImpresion(participantes, "todos");
    expect(lista.map((p) => p.etiqueta)).toEqual([
      "Persona 1",
      "Persona 2",
      "Persona 3",
      "Persona 4",
    ]);

    const firmasApoderado = firmasDeCaso({
      autor: "GARCÍA Mario",
      participantes,
      modo: { estudianteId: 10 },
      instancia: "comite",
    });
    expect(firmasApoderado).toHaveLength(4);
    expect(firmasApoderado[0].subtitulo).toBe("GARCÍA Mario");
    expect(firmasApoderado[1].subtitulo).toBe("QUISPE Ana · 3.° B");
    expect(firmasApoderado[2].subtitulo).toMatch(/Apoderado\(a\) de QUISPE Ana/);
    expect(firmasApoderado[3].titulo).toMatch(/Comité de Gestión del Bienestar/);

    const firmasOcultas = firmasDeCaso({
      autor: "GARCÍA Mario",
      participantes,
      modo: "todos",
      instancia: "toe",
    });
    expect(firmasOcultas[0].subtitulo).toBe("Firma y cargo");

    // En reconsideración muestra venceResolucion y fueraDePlazo con las claves reales guardadas en BD.
    const actRecons = prepararActuacionImpresion(
      {
        tipo: "reconsideracion",
        personaId: 10,
        personaNombre: "QUISPE Ana",
        comunicadoFamilia: false,
        medio: null,
        responsable: null,
        asistentes: null,
        entidad: null,
        documento: null,
        resultado: null,
        autor: "Director",
        datos: {
          etapa: "presentacion",
          solicitante: "Madre de Ana",
          venceResolucion: "2026-03-17",
          fueraDePlazo: true,
        },
      },
      "ninguno",
      new Map(),
    );
    expect(actRecons.campos).toContainEqual(["Plazo de resolución", "17/03/2026"]);
    expect(actRecons.campos).toContainEqual([
      "Observación de plazo",
      "Presentada fuera del plazo de 3 días hábiles",
    ]);
  });
});
