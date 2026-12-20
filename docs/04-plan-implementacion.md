# Plan de implementación

**Proyecto:** Sistema de incidencias y disciplina escolar
**Versión:** 3.0, 19 de diciembre de 2026
**Base:** [ERS v3.0](02-ers.md) y [Diseño técnico v3.0](03-diseno-tecnico.md)

No se inicia una etapa sin que la anterior tenga sus pruebas pasando (`npm run comprobar`). Las migraciones de base de datos se prueban primero en PGlite y en PostgreSQL local antes de aplicarse en Neon.

## 1. Línea base actual (v2.0 desplegada, antes de estrenar con el colegio)

| Parte | Estado al 19 de diciembre de 2026 |
|---|---|
| Infraestructura y respaldos | Publicada en `https://tu-instancia.onrender.com` (Render), PostgreSQL 18 en Neon (migraciones `0000` a `0004`), avisos por Apps Script verificados y copia semanal en GitHub restaurada con éxito |
| Aplicación v2.0 | Entregas 1, 2 y 3 más auditoría final terminadas (167 pruebas automáticas). Aún sin datos reales del colegio |
| Adecuación v3.0 (DS 021-2026 + mejoras + UI) | **Completada y verificada** (etapas A, B, C y D, auditoría integral, 190+ pruebas automáticas y `next build` en verde). Pendiente aplicar migración `0005` en Neon y publicar en Render |

**Recordatorio de seguridad vigente:** antes de cargar la matrícula y nómina reales del colegio hay que renovar las claves de Neon, Google OAuth y `BETTER_AUTH_SECRET`.

---

## 2. Plan de implementación — Versión 3.0

### Etapa A. Esquema de datos, catálogo DS 021-2026, calendario y permisos

Deja lista toda la base de datos y las reglas centrales de autorización y plazos sin romper las pruebas existentes.

| # | Tarea | Archivos principales | Requisitos / Reglas |
|---|---|---|---|
| A.1 | Esquema v3.0 y migración `0005_adecuacion_ds021.sql`: tabla `bimestre`, tabla `incidencia_tipo` (migrando `incidencia.tipo_id`), columnas `ambito`, `codigo_norma` y `ventana` en `tipo_incidencia`, `duda_gravedad` en `incidencia`, `persona_id`, `comunicado_familia` y `datos` (`jsonb`) en `actuacion`, valor `apoyo_acreditado` en `clase_anotacion` y semilla completa de los 36 tipos del DS 021-2026 | `src/db/esquema.ts`, `src/db/migraciones/0005_adecuacion_ds021.sql`, `pruebas/datos.ts` | RF-03, RF-08, RF-09, RF-13, RF-29, RN-15 |
| A.2 | Módulo de calendario escolar (autoinicialización y edición de los 4 bimestres por año) y utilidades puras de plazos en horas y días hábiles (`America/Lima`) | `src/plazos.ts`, `src/modulos/calendario.ts`, `src/textos.ts` | RF-29, RN-17 |
| A.3 | Actualización de permisos y avisos: etiqueta *Comité de Gestión del Bienestar*, gestión del Director en casos graves, permiso exclusivo `dictaSancion()`, permiso `imprimeCaso()` para autores de leves, acceso de TOE a estadísticas y aviso por correo a **Director + TOE** en toda incidencia grave, muy grave, urgente o con duda de gravedad | `src/permisos.ts`, `src/modulos/acceso.ts`, `src/modulos/avisos.ts`, `src/modulos/usuarios.ts` | RF-02, RF-15, RF-20, RF-26, RN-04, RN-07, RN-11, RN-14 |

**Verificación Etapa A:** `pruebas/permisos.test.ts` y `pruebas/correo.test.ts` actualizadas y pasando con los nuevos roles, suplencias y catálogo normativo.

---

### Etapa B. Registro multi-tipo ágil, buscador por aula y actuaciones con debido proceso

Construye las nuevas capacidades operativas de registro y seguimiento de casos.

| # | Tarea | Archivos principales | Requisitos / Reglas |
|---|---|---|---|
| B.1 | Búsqueda avanzada de personas: filtros por tipo (*estudiante* / *trabajador*), grado y sección (devolviendo la lista completa del salón al elegir grado y sección), e indicador discreto de *apoyo o autorización acreditada* vigente en participantes | `src/modulos/personas.ts`, `src/app/(privado)/acciones.ts`, `pruebas/personas.test.ts` | RF-08, RF-10 |
| B.2 | Incidencias multi-tipo, duda de gravedad y acción inmediata integrada: crear y corregir incidencias con uno o varios tipos, sugerencia de gravedad máxima, marca `dudaGravedad` y registro atómico opcional de medida inmediata, comunicación a familia y **cierre directo** en faltas leves; ampliar filtros de bandeja (bimestre, ámbito y búsqueda textual) | `src/modulos/incidencias.ts`, `src/app/(privado)/acciones.ts`, `pruebas/casos.test.ts` | RF-09, RF-12, RF-14, RF-30, RN-01, RN-03, RN-04 |
| B.3 | Actuaciones estructuradas (11 tipos con unión discriminada Zod, **filtradas por rol y caso** para evitar ruido), aviso ágil de descargo y chips opcionales `7.4` en medidas sancionadoras, flujo de dirimencia de gravedad por el Comité (`7.2.a`) y reconsideración de separación definitiva (`9.2`, con reapertura controlada) | `src/modulos/actuaciones.ts`, `src/modulos/atenciones.ts`, `pruebas/casos.test.ts` | RF-13, RF-18, RF-19, RF-31, RN-07, RN-16, RN-17, RN-19 |
| B.4 | Adecuación de anonimización a v3.0: vaciado de `actuacion.datos` y `persona_id`, e inclusión de textos libres de `actuacion.datos` en la revisión manual de casos compartidos | `src/modulos/anonimizacion.ts`, `pruebas/entrega3.test.ts` | RF-28, ERS 6 |

**Verificación Etapa B:** pruebas unitarias e integración en `pruebas/casos.test.ts`, `pruebas/personas.test.ts` y `pruebas/entrega3.test.ts` cubriendo multi-tipo, cierre en un paso, bloqueo de sanciones sin criterios/descargo, dirimencia, reconsideración y anonimización de `jsonb`.

---

### Etapa C. Alertas normativas bimestrales, resumen de conducta, tardanzas e impresión de actas

Cierra las reglas de negocio del DS 021-2026-MINEDU sobre asistencia, reincidencia, valoración de conducta y entrega de copias.

| # | Tarea | Archivos principales | Requisitos / Reglas |
|---|---|---|---|
| C.1 | Tardanzas con contador bimestral en puerta y nota de prohibición de impedir el ingreso (`10.4`); motor SQL de alertas normativas: 3 y 4+ tardanzas en el bimestre (`7.3.1.d`), 3+ faltas leves disciplinarias en bimestre/año excluyendo *Protección* (`7.3.1.b`, `8.3.2.a`), 2 y 3 suspensiones en el año (`8.3.2.b/c`) e indicadores de comunicación previa a familia | `src/modulos/asistencia.ts`, `src/modulos/alertas.ts`, `pruebas/asistencia.test.ts` | RF-22, RF-25, RN-13, RN-15, RN-18 |
| C.2 | Módulo de resumen disciplinario por bimestre y anual para el perfil del estudiante (nota de conducta `5.7`) **+ función `sugerirMedidas()`** (correctivas y sancionadoras según gravedad e historial, `8.3.1`/`8.3.2`, excluyendo *Protección*), y filtro por bimestre + desglose por ámbito y medidas en Estadísticas | `src/modulos/conducta.ts`, `src/modulos/estadisticas.ts`, `pruebas/entrega3.test.ts` | RF-26, RF-31, RF-32, RN-13 |
| C.3 | Impresión formal en A4 con bloques de firma (`8.2`) y selector de resguardo: *Informe completo*, *Copia para apoderado de [Estudiante]* (conserva los datos de ese estudiante y anonimiza a los demás menores) y *Ocultar todos*; habilitado también al autor en sus leves | `src/componentes/imprimir.tsx`, `src/componentes/caso.tsx`, `src/app/(privado)/incidencias/[id]/page.tsx`, `src/app/(privado)/atenciones/[id]/page.tsx` | RF-20, ERS 5 y 6 |

**Verificación Etapa C:** pruebas automáticas de alertas bimestrales/anuales (verificando que los casos de *Protección* y las tardanzas justificadas no disparen faltas) y de estadísticas por bimestre.

---

### Etapa D. Renovación integral de la interfaz de usuario (UI/UX) y documentación de usuario

Moderniza la experiencia en todas las pantallas manteniendo ligereza y accesibilidad móvil/escritorio.

| # | Tarea | Archivos principales | Requisitos / Reglas |
|---|---|---|---|
| D.1 | Sistema visual base y navegación adaptable: paleta, tipografía, tarjetas, componente `<Insignia />` (gravedad, estado, ámbito, papel y plazos), cabecera de escritorio con acción `+ Registrar` y barra inferior fija en móvil con menú *Más* | `src/app/globals.css`, `src/app/(privado)/layout.tsx`, `src/componentes/navegacion.tsx`, `src/componentes/campos.tsx`, `src/componentes/marca.tsx`, `src/app/ingresar/page.tsx` | RF-33, RNF-01, RNF-07 |
| D.2 | Pantallas de registro y búsqueda renovadas: formulario `/incidencias/nueva` (y edición) organizado en bloques con selector multi-tipo filtrable por pestañas, buscador de participantes por grado/sección con selección directa del salón, y panel de medida inmediata y cierre rápido | `src/componentes/incidencia-campos.tsx`, `src/componentes/participantes.tsx`, `src/app/(privado)/incidencias/nueva/page.tsx`, `src/app/(privado)/incidencias/[id]/editar/page.tsx`, `src/app/(privado)/asistencia/tardanza/tardanza.tsx` | RF-09, RF-10, RF-22, RF-30, RF-33 |
| D.3 | Bandeja y expedientes en 2 columnas con línea de tiempo: tarjetas ricas en Bandeja (chips de tipos, indicadores de plazo de 24 h / 3 d / 5 d, alertas agrupadas), vista de expediente en `/incidencias/[id]` y `/atenciones/[id]` con **panel de medidas sugeridas**, línea de tiempo de actuaciones y formulario dinámico filtrado por rol | `src/app/(privado)/page.tsx`, `src/componentes/lista-incidencias.tsx`, `src/componentes/lista-atenciones.tsx`, `src/componentes/caso.tsx`, `src/componentes/actuaciones.tsx`, `src/app/(privado)/incidencias/[id]/page.tsx`, `src/app/(privado)/atenciones/[id]/page.tsx`, `src/app/(privado)/atenciones/page.tsx` | RF-12, RF-13, RF-17, RF-31, RF-33, RN-19 |
| D.4 | Perfil con resumen bimestral de conducta, administración de tipos v3.0 y bimestres, estadísticas mejoradas y actualización de la guía de uso | `src/app/(privado)/personas/[id]/page.tsx`, `src/componentes/historial.tsx`, `src/app/(privado)/administracion/page.tsx`, `src/app/(privado)/administracion/tipos/page.tsx`, `src/app/(privado)/administracion/bimestres/page.tsx`, `src/app/(privado)/estadisticas/page.tsx`, `docs/05-guia.md` | RF-03, RF-26, RF-29, RF-32, RF-33 |

**Verificación Etapa D:**
1. `npm run comprobar` (ESLint + TypeScript + todas las pruebas de Vitest) en verde.
2. `npm run build` sin advertencias.
3. Revisión visual en navegador a `360 px` (móvil), `1280 px` (escritorio) y vista previa de impresión A4 probando los roles *Docente*, *Auxiliar*, *TOE*, *Director*, *Comité* y *Administrador*.

---

## 3. Lista de comprobación antes de publicar v3.0 y estrenar con el colegio

- [x] Aprobar la documentación v3.0 (`01-vision.md` a `04-plan-implementacion.md`).
- [x] Completar las etapas A, B, C y D con `npm run comprobar` y `npm run build` en verde.
- [ ] Limpiar cualquier registro de prueba en Neon, aplicar la migración `0005` en Neon con la conexión directa y subir `main` para despliegue en Render.
- [ ] Comprobar en producción el ingreso con Google, el registro de una falta leve con cierre en un paso, el aviso por correo de una grave a Director y TOE, y una copia semanal manual.
- [ ] Renovar las claves (`DATABASE_URL`, Google OAuth, `BETTER_AUTH_SECRET`, `CORREO_CLAVE`).
- [ ] Configurar con subdirección las fechas oficiales de los 4 bimestres, importar nómina y matrícula reales y designar a los integrantes del Comité de Gestión del Bienestar.
