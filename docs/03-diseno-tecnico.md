# Diseño técnico

**Proyecto:** Sistema de incidencias y disciplina escolar
**Versión:** 3.0, 19 de diciembre de 2026
**Requisitos:** [ERS v3.0](02-ers.md)

## 1. Arquitectura

Una sola aplicación monolítica moderna y una sola base de datos relacional. Cero servicios nuevos, cero costo adicional de infraestructura.

```mermaid
flowchart LR
    U["Personal (celular o PC)"] -->|HTTPS| A["Aplicación Next.js 16 (Render)"]
    A --> D[("PostgreSQL 18 (Neon)")]
    A -->|Ingreso OAuth| G["Google"]
    A -->|Avisos sin datos sensibles| M["Relé HTTPS (Apps Script / Gmail)"]
    D -->|Copia cifrada cada domingo| S[("GitHub privado")]
```

| Pieza | Elección | Por qué |
|---|---|---|
| Aplicación | Next.js 16 (App Router, Server Actions) + TypeScript | Pantallas, validación y servidor en un solo proyecto y lenguaje |
| Interfaz | Tailwind CSS 4 + iconos SVG propios | Permite renovar toda la interfaz sin instalar librerías pesadas de componentes |
| Base de datos | PostgreSQL 18 en Neon (gratis hasta 1 GB) | Transacciones ACID, `jsonb`, índices parciales y capacidad para más de 5 años |
| Alojamiento | Render (contenedor Docker) | Despliegue automático desde `main` |
| Ingreso | Better Auth con Google | Sesiones de 60 min, solo correos activos de la nómina |
| Adjuntos | `bytea` en PostgreSQL (imágenes reducidas a 1600 px en cliente) | Un único respaldo semanal cubre datos y evidencias |
| Informes y actas | Vista HTML dedicada para `@media print` en A4 | Genera PDF o impresión con firmas y ocultamiento selectivo sin librerías externas |
| Correo | Apps Script institucional por HTTPS (`CORREO_RELE`) o SMTP | Funciona en Render gratuito y envía hasta 100/1500 avisos diarios gratis |

**Dependencias de producción:** `next`, `react`, `react-dom`, `drizzle-orm`, `pg`, `better-auth`, `zod`, `nodemailer`, `read-excel-file`. **No se añade ninguna dependencia nueva para la versión 3.0.**

## 2. Organización del código

```text
src/
  app/                 Rutas, layouts y Server Actions
    (privado)/         Bandeja, registro, expediente, atenciones, asistencia, personas, estadísticas, admin
  componentes/         Sistema visual reutilizable (insignias, tarjetas, navegación, buscador por aula, línea de tiempo, impresión)
  modulos/             Lógica de negocio pura y consultas SQL
    acceso.ts          Filtros SQL de visibilidad y conflicto de interés (RN-10, RN-11)
    actuaciones.ts     Esquemas Zod discriminados por tipo, debido proceso (RN-16) y línea de tiempo
    adjuntos.ts        Verificación por firma binaria y descarga autorizada
    alertas.ts         Motor SQL de alertas normativas (bimestre, año y por tipo)
    anonimizacion.ts   Borrado definitivo (incluyendo jsonb de actuaciones y bitácora) y revisión manual
    asistencia.ts      Lista diaria, tardanzas con contador bimestral y matriz SIAGIE
    atenciones.ts      Apertura, derivación, dirimencia, cierre y reapertura por reconsideración
    avisos.ts          Destinatarios según gravedad/plazo 24 h (Director + TOE + Comité)
    calendario.ts      Bimestres del año escolar y cálculo de plazos en días hábiles
    conducta.ts        Resumen disciplinario por bimestre/año y sugerencia de medidas (8.3.1 / 8.3.2)
    estadisticas.ts    Agregados por año, bimestre, mes, grado y sección
    importacion/       Lectura y conciliación de Excel de matrícula y personal
    incidencias.ts     Creación multi-tipo con medida inmediata/cierre opcional, edición y filtros
    personas.ts        Perfiles, búsqueda filtrada por tipo/grado/sección y anotaciones
    usuarios.ts        Accesos, catálogo de tipos DS 021-2026 y revisión semestral
  auth.ts              Configuración de Better Auth
  bitacora.ts          Registro transaccional de auditoría
  permisos.ts          Reglas centralizadas: puede(), gestiona(), dictaSancion(), imprimeCaso(), corrige()
  plazos.ts            Funciones puras de horas y días hábiles en zona America/Lima
  sesion.ts            Obtención de sesión activa y respuesta 404 ante accesos denegados
  textos.ts            Catálogos fijos, etiquetas normativas y formateo es-PE
  db/                  Esquema Drizzle y migraciones SQL (0000 a 0005)
```

## 3. Modelo de datos (Versión 3.0)

Quince tablas de negocio (más las tres de sesión de Better Auth). Respecto de v2.0 solo se añaden **dos tablas pequeñas** (`incidencia_tipo` y `bimestre`) y columnas puntuales en tablas existentes: máxima expresividad sin sobreingeniería.

```mermaid
erDiagram
    persona ||--o| usuario : "puede tener"
    persona ||--o{ matricula : tiene
    persona ||--o{ anotacion : tiene
    persona |o--o{ participante : participa
    persona |o--o{ actuacion : "afecta o declara"
    incidencia ||--|{ incidencia_tipo : clasifica
    tipo_incidencia ||--o{ incidencia_tipo : tipifica
    incidencia ||--o{ participante : involucra
    incidencia ||--o{ atencion_incidencia : integra
    atencion ||--|{ atencion_incidencia : agrupa
    incidencia |o--o{ actuacion : registra
    atencion |o--o{ actuacion : registra
    incidencia |o--o{ adjunto : adjunta
    atencion |o--o{ adjunto : adjunta
    matricula ||--o{ asistencia : marca
    usuario ||--o{ bitacora : genera
    bimestre }o--|| matricula : "mismo año"
```

### Tablas y cambios en la migración `0005_adecuacion_ds021.sql`

| Tabla | Campos principales y novedades en v3.0 |
|---|---|
| `persona` | Sin cambios: `tipo`, `nombre`, `dni`, `telefono`, `cargo`, `apoderado_nombre`, `apoderado_telefono`, `activo`, `anonimizada_en` |
| `matricula` | Sin cambios: `persona_id`, `anio`, `grado` (1–5), `seccion`, `activa` |
| `bimestre` *(nueva)* | `id`, `anio`, `numero` (`1..4`), `inicio` (`date`), `fin` (`date`). Índice único `(anio, numero)` y `check (inicio <= fin)` |
| `anotacion` | Se amplía `clase_anotacion` con `'apoyo_acreditado'` (num. 6.9: autorización o ajuste razonable vigente, sin diagnóstico médico) |
| `usuario` | Sin cambios estructurales: `persona_id`, `correo`, `funcion`, `es_admin`, `es_comite`, `activo` (`es_comite` representa al **Comité de Gestión del Bienestar**) |
| `tipo_incidencia` | Añade `ambito` (`'disciplina' \| 'proteccion'`, por defecto `'disciplina'`), `codigo_norma` (`text`, ej. `'7.3.1.c'`) y `ventana` (`'dias' \| 'bimestre' \| 'anio'`). Se actualiza el catálogo inicial con toda la tipificación del DS 021-2026 |
| `incidencia` | Se elimina `tipo_id` directo (migrando sus datos a `incidencia_tipo`). Añade `duda_gravedad` (`boolean not null default false`, num. 7.2.a) |
| `incidencia_tipo` *(nueva)* | `incidencia_id`, `tipo_id`. Clave primaria compuesta `(incidencia_id, tipo_id)` e índice por `tipo_id` |
| `participante` | Sin cambios: `incidencia_id`, `persona_id`, `papel`, `detalle`, `grado`, `seccion` |
| `atencion` | Sin cambios estructurales: `a_cargo` (`toe`, `comite`), `gravedad`, `estado`, `motivo_cierre`, `resultado`, `cerrada_en` |
| `atencion_incidencia` | Sin cambios: `atencion_id`, `incidencia_id`, `es_referencia` |
| `actuacion` | Añade `persona_id` (`integer references persona(id)`, estudiante destinatario o declarante), `comunicado_familia` (`boolean not null default false`, requisito de reincidencia 5.13/7.3.1) y `datos` (`jsonb`, campos específicos validados por tipo) |
| `adjunto` | Sin cambios: `incidencia_id` o `atencion_id`, `nombre`, `formato`, `tamano`, `contenido` |
| `asistencia` | Sin cambios: `matricula_id`, `fecha`, `estado`, `justificada`, `hora_llegada`, `motivo` |
| `bitacora` | Sin cambios: `fecha`, `usuario_id`, `accion`, `tabla`, `registro_id`, `detalle` |

### Decisiones técnicas que evitan sobreingeniería

1. **Una sola tabla `actuacion` + `datos jsonb` tipado con Zod:**
   En vez de crear 11 tablas distintas para descargos, citaciones, sanciones o reconsideraciones, las columnas transversales (`tipo`, `estado`, `fecha`, `persona_id`, `comunicado_familia`, `descripcion`, `resultado`) son columnas SQL reales para filtrar y contar rápido, mientras que los detalles propios de cada tipo viajan en `datos` (`jsonb`) validados con `z.discriminatedUnion("tipo", [...])`. Así hay una sola línea de tiempo, una sola consulta de pendientes y un solo flujo de auditoría.

2. **Esquema discriminado de actuaciones (`src/modulos/actuaciones.ts`):**
   - `intervencion_inmediata`: `{ accionInmediata: string }`
   - `medida_proteccion`: `{ medidasResguardo: string }` (+ `personaId` protegida)
   - `comunicacion_familia`: `{ familiar: string; parentesco: string; fechaCitacion?: string; horaCitacion?: string }` (`comunicadoFamilia = true`)
   - `descargo`: `{ declarante: "estudiante" | "apoderado" | "ambos"; acompanadoPor?: string; firmoActa: boolean }`
   - `reunion_compromiso`: `{ acuerdos: string; accionReparadora?: string; fechaSeguimiento?: string }`
   - `medida_correctiva`: `{ subtipo: "amonestacion_verbal" | "reparacion_dano" | "restriccion_recreacion" | "separacion_aula"; duracionODetalle?: string }`
   - `medida_sancionadora`: `{ subtipo: "suspension_temporal" | "matricula_condicional" | "separacion_definitiva"; diasHabiles?: 1 | 2 | 3; fechaInicio?: string; fechaFin?: string; causal: string; criterios74: ("edad_condicion" | "historial" | "contexto" | "grado_dano" | "arrepentimiento")[]; justificacionProporcionalidad: string; sinDescargoMotivo?: string; comunicadoUgel?: boolean }`
   - `acompanamiento`: `{ modalidad: "interno_ie" | "salud_publica" | "particular_familia"; institucion?: string }`
   - `pronunciamiento_comite`: `{ clase: "dirimencia_gravedad" | "acuerdo_colegiado"; gravedadDirimida?: "leve" | "grave" | "muy_grave"; integrantes: string }`
   - `reconsideracion`: `{ etapa: "presentacion" | "resolucion"; solicitante: string; fallo?: "fundada" | "infundada"; medidaResultante?: string }`
   - `derivacion`: `{ infraccionPenal: boolean }` (+ `entidad`, `documento` en columnas existentes)

3. **Creación atómica de incidencia + medida inmediata + cierre opcional:**
   `crearIncidencia()` ejecuta en una única transacción: insertar `incidencia`, insertar filas en `incidencia_tipo`, guardar `participante` (copiando matrícula activa a la fecha del hecho), insertar la `actuacion` inicial si el usuario llenó el bloque de medida inmediata (y `comunicadoFamilia` si avisó a los padres), marcar `estado = 'cerrada'` si es leve y marcó cierre inmediato, y escribir en `bitacora`.

4. **Calendario de bimestres con autoinicialización (`src/modulos/calendario.ts`):**
   Si un año escolar aún no tiene filas en `bimestre`, el sistema usa (y ofrece guardar con un clic en *Administración*) cuatro bimestres por defecto del año (`mar-01..may-15`, `may-18..jul-24`, `ago-10..oct-16`, `oct-19..dic-22`). Determinar a qué bimestre pertenece una fecha es una comparación simple `fecha between inicio and fin`.

5. **Plazos legales en horas y días hábiles (`src/plazos.ts`):**
   Funciones puras sobre `America/Lima` (lunes a viernes):
   - **Comunicación 24 h (num. 8.2):** incidencia `grave` o `muy_grave` en estado `registrada` muestra tiempo restante o alerta `> 24 h sin atender`.
   - **Dirimencia 3 días hábiles (num. 7.2.a):** incidencia o atención con `duda_gravedad = true` muestra fecha límite a los 3 días hábiles; al registrar un `pronunciamiento_comite` con `gravedadDirimida`, se actualiza la gravedad y `duda_gravedad` pasa a `false`.
   - **Reconsideración 3 / 5 días hábiles (num. 9.2):** tras una `separacion_definitiva`, habilita registrar `reconsideracion (presentacion)` (advirtiendo si pasaron más de 3 días hábiles) y calcula el vencimiento de 5 días hábiles para la `resolucion`.

6. **Motor de alertas normativas (`src/modulos/alertas.ts`):**
   Consulta SQL unificada que nunca devuelve alertas sobre el propio usuario ni sobre casos ocultos por conflicto de interés:
   - **Tardanzas del bimestre actual (`7.3.1.d`):** cuenta `asistencia.estado = 'tardanza' and not justificada` dentro del bimestre vigente. Con `3` emite alerta preventiva (*«Avisar a familia»*); con `>= 4` emite alerta de falta grave, indicando si existe `comunicado_familia` en el bimestre. Desaparece cuando ya se abrió atención o incidencia de tardanza reiterada en ese bimestre.
   - **Acumulación de faltas leves (`7.3.1.b` y `8.3.2.a`):** cuenta incidencias distintas no anuladas de `ambito = 'disciplina'` y `gravedad = 'leve'` en el año escolar (y cuántas caen en el bimestre actual) donde el estudiante es `presunto_responsable`, indicando en cuántas consta `comunicado_familia = true`. Al llegar a `3`, avisa a TOE y Dirección.
   - **Acumulación de suspensiones (`8.3.2.b` y `8.3.2.c`):** cuenta actuaciones realizadas de `tipo = 'medida_sancionadora'` con `datos->>'subtipo' = 'suspension_temporal'` para el estudiante en el año escolar (`2` → evaluar matrícula condicional; `3` → evaluar separación definitiva).
   - **Reiteración configurable por tipo:** mantiene la consulta por `tipo_incidencia` respetando su `ventana` (`dias`, `bimestre` o `anio`) y `ambito`.

## 4. Permisos y debido proceso

`src/permisos.ts` concentra todas las decisiones de autorización:

- **`puede(u, permiso)`:**
  - `ver_estadisticas`: `directivo`, `director`, `toe` o `esComite`.
  - Los demás permisos generales mantienen su separación estricta (`administrar` no ve relatos).
- **`gestiona(u, caso)`:**
  - Siempre `false` si `!u.activo || caso.implicado`.
  - Si el caso tiene `dudaGravedad` o `aCargo === "comite"` (o `gravedad === "muy_grave"` sin atención abierta, o `!caso.hayToe`): gestiona el `director`, o un miembro con `esComite` cuando `!caso.hayDirector` (RN-11).
  - Si el caso está a cargo de TOE (`leve` o `grave`): gestiona `toe` **y también el `director`** cuando es `grave` (o cuando interviene para medidas IX.b), corrigiendo el bloqueo que tenía en v2.0.
- **`dictaSancion(u, caso)`:**
  - Solo `u.funcion === "director"` sin conflicto de interés, o miembro con `esComite` únicamente cuando el Director está implicado o inactivo (`!caso.hayDirector`, RN-11).
- **`imprimeCaso(u, caso)`:**
  - Quien `gestiona(u, caso)` **o** el autor de una incidencia `leve` propia no anulada (`creadoPor === u.id && !implicado && gravedad === 'leve'`).
- **`sugerirMedidas(gravedad, ambito, resumenEstudiante)` en `src/modulos/conducta.ts`:**
  Función pura y testeable que devuelve la lista priorizada de medidas correctivas y/o sancionadoras sugeridas según el Anexo A.4 del ERS (con su etiqueta, tipo de actuación preseleccionable y referencia normativa breve), más una nota explícita de que la decisión es humana y exige valorar el caso. Para casos de `ambito === "proteccion"` no sugiere sanciones al afectado, sino *Medida de protección*, *Acompañamiento* y, si aplica, *Derivación*.
- **Guardia ágil de debido proceso en servidor (`crearActuacion`):**
  - Si `tipo === "medida_sancionadora"`, el servidor exige: (1) `dictaSancion(u, caso)` y (2) `personaId` presente.
  - Los criterios `7.4` (`criterios74`) y la justificación se ofrecen como chips rápidos y campo breve **opcionales** (se recomienda marcar al menos uno, sin bloquear con un cuestionario largo).
  - Si aún no existe una actuación de `tipo = 'descargo'` para ese `personaId` en el caso, la pantalla muestra un **aviso destacado** con un enlace/campo de una línea (*«Si no se recibió descargo, anota brevemente el motivo, ej.: citado y no asistió»*) para dejar constancia sin obligar a abandonar el formulario.
- **Formularios filtrados por rol (anti-burocracia, `RN-19`):**
  - En una incidencia leve fuera de atención, el docente/auxiliar ve únicamente: *Intervención inmediata*, *Comunicación a familia*, *Versión o descargo*, *Reunión y compromiso* y *Medida correctiva* (con preselección de la sugerida).
  - *Medida sancionadora*, *Pronunciamiento del Comité* y *Reconsideración* solo se muestran a quien tiene competencia para registrarlas (`Director` / `Comité`).

## 5. Anonimización e integridad de datos personales

Al anonimizar a una persona en `src/modulos/anonimizacion.ts`:

1. Se mantiene el bloqueo si sigue activa en el colegio o tiene casos abiertos / graves sin atender.
2. En los casos donde ya no queda ningún participante identificable (`vaciarCasos`), además de limpiar relatos, motivos y adjuntos, se ejecuta `set datos = null, persona_id = null` en `actuacion`.
3. En los casos compartidos con otras personas aún identificables:
   - Se desvincula `actuacion.persona_id = null` cuando apuntaba a la persona anonimizada.
   - `paraRevisar()` y `guardarRevision()` incluyen también los campos textuales libres dentro de `actuacion.datos` (`acuerdos`, `accionReparadora`, `familiar`, `justificacionProporcionalidad`, etc.) para que quien lleva el caso elimine cualquier mención nominal sin dejar rastro en bitácora.

## 6. Diseño de interfaz de usuario (UI/UX) e impresión

### 6.1 Sistema visual institucional

- **Identidad y contraste:** cabecera en azul institucional (`#163e57`) con subtítulo del colegio y rol activo; fondo de trabajo en gris pizarra muy claro (`#f4f6f8`); tarjetas blancas con borde `slate-200/90` y sombra sutil (`shadow-xs`).
- **Insignias semánticas unificadas (`<Insignia />`):**
  - Gravedad: *Leve* (azul pizarra suave), *Grave* (ámbar con borde), *Muy grave* (rojo intenso con borde), *Urgente* (punto rojo e ícono de alerta), *Duda de gravedad* (índigo).
  - Ámbito: etiqueta discreta *Protección* en casos que no son faltas disciplinarias.
  - Plazos: chips visibles `Plazo 24 h`, `Dirimencia · vence dd/mm`, `Reconsideración · vence dd/mm`, `Vencida`.
- **Navegación adaptable:**
  - **Escritorio (`>= 768px`):** barra superior con secciones activas resaltadas, contador en *Bandeja* y botón destacado `+ Registrar` a la derecha.
  - **Celular (`< 768px`):** cabecera compacta arriba y **barra de navegación inferior fija** (`print:hidden`) con los accesos diarios del rol (*Bandeja*, *Registrar*, *Asistencia* o *Atenciones*, y menú desplegable *Más* para *Personas*, *Estadísticas*, *Administración*, *Bitácora*), con áreas táctiles mínimas de `44x44 px`.

### 6.2 Pantallas clave

1. **Registro de incidencia (`/incidencias/nueva`) en bloques claros:**
   - **Bloque 1 — Clasificación:** buscador instantáneo de tipos + pestañas rápidas (*Faltas leves* abierta por defecto para no hacer desplazarse por 36 tipos en el día a día, *Faltas graves*, *Faltas muy graves*, *Protección*). Selección múltiple con chips removibles; cálculo automático de gravedad sugerida + casilla discreta *«Tengo duda sobre la gravedad»* (solo visible cuando se requiere).
   - **Bloque 2 — Personas involucradas:** filtro segmentado (*Estudiantes* / *Personal*), selectores de *Grado* (`1.°`–`5.°`) y *Sección* (`A`–`Z`). Al elegir grado y sección se despliega la lista del salón para marcar alumnos y asignarles su papel con un toque; botón aparte para *«Persona externa o sin identificar»*.
   - **Bloque 3 — Hechos, fecha y lugar:** área de relato con guía breve de redacción objetiva (num. 8.2), fecha, hora y lugar.
   - **Bloque 4 — Medida inmediata y cierre rápido:** panel limpio (colapsable o de un toque) para dejar registrada la intervención/medida inmediata (mostrando la **sugerencia rápida** del `8.3.1` si es leve, y casilla *«Se comunicó a la familia»*); cuando la gravedad es *Leve*, muestra la casilla destacada **«Ya quedó resuelta con esta medida: cerrar incidencia»**.
   - **Bloque 5 — Evidencias opcionales:** carga de fotos/PDF/Word con vista previa del nombre y tamaño.

2. **Expediente de Incidencia y de Atención (`/incidencias/[id]`, `/atenciones/[id]`):**
   - En pantallas anchas (`lg:grid-cols-12`): columna principal (`8 cols`) con hechos, incidencias agrupadas y **línea de tiempo vertical** de actuaciones (cada hito con ícono según tipo, chips de campos específicos como días de suspensión o modalidad, estado y botón de actualización); columna lateral (`4 cols`) con estado, alertas de plazo, participantes (con indicador discreto si tienen *apoyo acreditado*), archivos adjuntos y acciones de gestión/impresión.

3. **Perfil del estudiante (`/personas/[id]`):**
   - Tarjeta superior con datos de contacto y matrícula activa, seguida del **Resumen de conducta por bimestre** (tabla compacta `I`, `II`, `III`, `IV`, `Total anual`: tardanzas injustificadas, faltas injustificadas, faltas leves, graves, muy graves, medidas y reconocimientos), anotaciones (incluyendo apoyos acreditados) e historial cronológico.

4. **Impresión A4 con resguardo selectivo y firmas (`<BarraImpresion />`):**
   - Antes de llamar a `window.print()`, una barra desplegable permite elegir:
     - *Informe institucional completo*
     - *Copia para apoderado de: [selector con cada estudiante del caso]* → mantiene visible el nombre y aula de ese estudiante y sustituye en participantes y metadatos a cualquier otro estudiante por `Estudiante reservado 1`, `Estudiante reservado 2`, mostrando aviso para verificar menciones dentro del texto libre.
     - *Ocultar todos los nombres*
   - Al imprimir (`print:block`), se añade al final de la hoja el **bloque formal de firmas** exigido por el num. 8.2: *Personal que registra*, *Estudiante (constancia de comunicación / versión)*, *Madre, padre o apoderado* y *Dirección / Coordinación TOE*.

## 7. Pruebas automáticas

Se mantienen y amplían sobre **Vitest + PGlite** (PostgreSQL real en memoria, sin red ni datos reales):

- **Permisos y conflicto de interés:** acceso del Director a casos graves, exclusividad del Director (y suplencia RN-11) en medidas sancionadoras, impresión de leves por su autor y bloqueo total a implicados.
- **Múltiples tipos y registro en un paso:** creación con varios tipos, cálculo de gravedad, medida inmediata integrada y cierre directo en leves.
- **Debido proceso, sugerencia de medidas y plazos:** función pura `sugerirMedidas()` cubriendo leves, 3 leves en bimestre/año, graves, 2 y 3 suspensiones, muy graves y exclusión de *Protección*; validación de `dictaSancion()` en sanciones y aviso ágil sin descargo; flujo de dirimencia (`7.2.a`) y reconsideración (`9.2`); cálculo de días hábiles.
- **Alertas normativas por bimestre y año:** 3 y 4+ tardanzas en el bimestre, 3+ leves disciplinarias vs. exclusión de casos de *Protección*, y acumulación de 2 y 3 suspensiones en el año.
- **Anonimización v3.0:** limpieza completa de `actuacion.datos` y revisión de textos en casos compartidos.
