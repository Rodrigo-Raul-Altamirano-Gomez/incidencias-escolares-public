# Documento de visión

**Proyecto:** Sistema de incidencias y disciplina escolar, I. E. Ejemplo, Ciudad
**Versión:** 3.0, 19 de diciembre de 2026
**Base normativa:** DS N.° 021-2026-MINEDU, DS N.° 004-2018-MINEDU (modificado) y Ley N.° 29733
**Sigue en:** [ERS](02-ers.md) · [Diseño técnico](03-diseno-tecnico.md) · [Plan](04-plan-implementacion.md) · [Guía](05-guia.md)

## Problema

Docentes y auxiliares anotan las incidencias en cuadernos propios. El colegio no puede consultar el historial continuo de un estudiante, detectar a tiempo reincidencias en el bimestre o en el año, verificar si hubo comunicación previa a la familia o si se recibió el descargo del estudiante, hacer seguimiento de medidas y compromisos ni sustentar con datos objetivos la valoración bimestral de conducta y las estadísticas institucionales exigidas por el **DS N.° 021-2026-MINEDU**.

## Solución

Una aplicación web sobria, clara y rápida desde el celular o la computadora, organizada en cuatro ejes:

1. **Registro rápido de incidencias:** cualquier trabajador habilitado registra hechos disciplinarios o de protección en una sola pantalla (solo tipo, gravedad y relato breve obligatorios), con búsqueda por grado y sección y cierre directo en un paso para faltas leves ya resueltas.
2. **Atenciones, sugerencia de medidas y debido proceso ágil:** TOE, el Director y el **Comité de Gestión del Bienestar** gestionan los casos según su competencia, viendo las **medidas correctivas o sancionadoras sugeridas** según el DS N.° 021-2026-MINEDU (siempre como orientación, nunca automáticas) y registrando solo los hitos que correspondan, sin formularios burocráticos.
3. **Asistencia y tardanzas por bimestre:** los auxiliares pasan lista, registran tardanzas viendo el acumulado bimestral del estudiante y obtienen la matriz mensual para SIAGIE.
4. **Historial, resumen de conducta y estadísticas:** perfil longitudinal por persona con resumen disciplinario por bimestre (insumo para la nota de conducta), copias imprimibles con firmas y resguardo de datos de terceros, estadísticas institucionales y anonimización por plazo legal.

Cada quien ve y gestiona únicamente lo que su función le permite, con control estricto de conflictos de interés.

## Alcance

**Incluye:** secundaria, turno mañana (unas 56 personas con acceso y ~560 estudiantes). Tipificación completa del DS N.° 021-2026-MINEDU, distinción entre faltas disciplinarias y hechos de protección, calendario de bimestres, alertas normativas de reincidencia y plazos legales.

**No incluye:** primaria, turno tarde, cuentas para estudiantes o familias, conexión automática con SíseVe o SIAGIE, tramitación judicial o administrativa externa, imposición automática de sanciones ni funcionamiento sin internet.

## Evolución y entregas

| Versión / Etapa | Contenido |
|---|---|
| v2.0 (Entregas 1–3, publicada) | Base desplegada: ingreso Google, importación Excel, incidencias simples, atenciones, asistencia, estadísticas y anonimización |
| v3.0 — Etapa A | Modelo de datos v3.0: múltiples tipos por incidencia, catálogo DS 021-2026 (disciplina vs. protección), bimestres y permisos Director / TOE / Comité |
| v3.0 — Etapa B | Registro ágil (búsqueda por grado/sección, medida inmediata y cierre en un paso, duda de gravedad) y actuaciones estructuradas con debido proceso |
| v3.0 — Etapa C | Alertas normativas bimestrales/anuales, plazos legales (24 h, 3 y 5 días hábiles), resumen bimestral de conducta e impresión de actas con firmas |
| v3.0 — Etapa D | Renovación integral de interfaz (UI/UX), navegación móvil/escritorio, pruebas completas y puesta a punto antes del estreno con el colegio |

## Principios

- **Cero burocracia tipo SíseVe.** Si registrar un hecho cotidiano toma más de un minuto, el personal vuelve al cuaderno. Solo se exige lo mínimo; lo demás son atajos opcionales de un toque y cada rol ve únicamente las acciones que usa.
- **Sugiere, nunca impone.** El sistema orienta qué medidas correctivas o sancionadoras contempla el DS N.° 021-2026-MINEDU según la gravedad y el historial del estudiante, pero la decisión final siempre es humana.
- **Útil y completo para el negocio, sin sobreingeniería.** Cada campo y pantalla responde a una necesidad real del trabajo diario del colegio o a una exigencia expresa del DS N.° 021-2026-MINEDU.
- **Costo cero o mínimo.** Una sola aplicación (Next.js en Render), una sola base de datos (PostgreSQL en Neon), avisos por Apps Script institucional y respaldos en GitHub privado. Sin librerías pesadas innecesarias.
- **Mantenible por una sola persona.** Código cohesivo, en español, con reglas de negocio y permisos centralizados y verificados con pruebas automáticas.
- **Debido proceso y protección de menores.** Nunca hay sanciones automáticas; se distingue víctima de presunto infractor; se resguardan terceros al entregar copias a las familias y se cumple la Ley N.° 29733.

## Riesgos

| Riesgo | Respuesta |
|---|---|
| Confundir situaciones de violencia sufrida con faltas disciplinarias | Los tipos separan *Disciplina* de *Protección*; los casos de protección nunca suman faltas ni afectan el resumen de conducta |
| Aplicar sanciones sin descargo previo o fuera de competencia | Las medidas sancionadoras solo las registra el Director, exigen criterios de proporcionalidad y advierten si falta el descargo |
| Trabajadores sin correo en la nómina | La importación los señala y subdirección completa el correo en *Personas* |
| Fuga de información sensible | Permisos en el servidor, bitácora completa, correos sin relato y copias para padres que ocultan nombres de otros menores |
| Pérdida de datos o fin del plan gratuito | Copia semanal verificada en GitHub; si crece el uso, Neon (~5 USD/mes) y Render (~7 USD/mes) escalan sin cambiar código |
