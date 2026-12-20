# Especificación de requisitos (ERS)

**Proyecto:** Sistema de incidencias y disciplina escolar, I. E. Ejemplo
**Versión:** 3.0, 19 de diciembre de 2026
**Base:** [entrevista con la subdirección](entrevista_corregida.md), Excel de matrícula y personal, **DS N.° 021-2026-MINEDU**, DS N.° 004-2018-MINEDU (modificado), Ley N.° 29733 y DS N.° 016-2024-JUS

## 1. Conceptos

| Término | Significado |
|---|---|
| **Incidencia** | Registro formal y objetivo de un hecho ocurrido o conocido por el personal. Puede reunir uno o varios tipos tipificados |
| **Ámbito** | Naturaleza del tipo de incidencia: **Disciplina** (falta estudiantil regulada por el DS 021-2026-MINEDU) o **Protección y bienestar** (violencia sufrida, riesgo o ausentismo donde el estudiante no es infractor) |
| **Atención** | Expediente institucional que agrupa una o varias incidencias relacionadas para su instrucción, medidas y seguimiento |
| **Actuación** | Toda acción documentada en una incidencia o atención: intervención inmediata, medida de protección, comunicación a la familia, descargo, reunión/compromiso, medida correctiva, medida sancionadora, acompañamiento, pronunciamiento del comité, reconsideración o derivación |
| **Descargo** | Versión de los hechos dada por el estudiante y/o su madre, padre o apoderado antes de determinar una medida (DS 021-2026, num. 8.2) |
| **Bimestre** | Cada uno de los cuatro periodos lectivos del año escolar sobre los que se miden tardanzas, reincidencias y el resumen de conducta |
| **Anotación** | Nota contextual en el perfil de una persona (antecedente, apoyo o autorización acreditada, seguimiento o reconocimiento). No es una falta |

## 2. Requisitos funcionales

La columna **Estado** distingue lo ya implementado en `v2.0` de lo que se amplía (`Mod. v3.0`) o añade (`Nuevo v3.0`).

### Accesos, catálogos y calendario escolar

| ID | Requisito | Estado |
|---|---|---|
| RF-01 | Ingresar con Google, solo con un correo registrado y activo. La sesión vence a los 60 minutos sin uso | v2.0 |
| RF-02 | Administrar usuarios: función, activo o inactivo, si es administrador y si integra el **Comité de Gestión del Bienestar** | Mod. v3.0 |
| RF-03 | Administrar tipos de incidencia: nombre, código normativo opcional (ej. `7.3.1.c`), **ámbito** (*disciplina* o *protección*), gravedad sugerida, si es urgente, ventana de alerta (*bimestre*, *año* o *N días*) y umbral de repeticiones | Mod. v3.0 |
| RF-04 | Consultar la bitácora (quién hizo o vio qué) y dejar constancia de la revisión semestral de accesos | v2.0 |
| RF-29 | Configurar las fechas de inicio y fin de los **4 bimestres** del año escolar (con valores iniciales estándar editables) para alertas normativas, filtros y resumen de conducta | Nuevo v3.0 |

### Personas, perfiles y apoyos

| ID | Requisito | Estado |
|---|---|---|
| RF-05 | Importar matrícula y personal desde Excel: subir, confirmar columnas, revisar diferencias y aceptar. Las filas con problemas se listan y no detienen el resto | v2.0 |
| RF-06 | Registrar y corregir personas a mano: datos, contacto del apoderado, cambio de sección o retiro | v2.0 |
| RF-07 | Ver el perfil de una persona con su historial: secciones por año, incidencias y papel que tuvo, atenciones, anotaciones y asistencia. En trabajadores, también lo que registraron o modificaron | v2.0 |
| RF-08 | Escribir anotaciones en el perfil: **antecedente**, **apoyo o autorización acreditada** (ej. uso autorizado de dispositivo o ajuste razonable por salud/discapacidad acreditada ante la IE, num. 6.9, sin consignar diagnósticos clínicos), **seguimiento** o **reconocimiento** | Mod. v3.0 |
| RF-32 | Mostrar en el perfil del estudiante un **resumen bimestral y anual de conducta** (faltas leves, graves y muy graves como presunto responsable, tardanzas e inasistencias injustificadas, medidas aplicadas y reconocimientos) que sirva de sustento objetivo para la nota de conducta en SIAGIE (num. 5.7) | Nuevo v3.0 |

### Registro y gestión de incidencias

| ID | Requisito | Estado |
|---|---|---|
| RF-09 | Registrar una incidencia eligiendo **uno o varios tipos** (con buscador rápido y agrupación por ámbito y gravedad), gravedad sugerida automáticamente por el tipo más grave, opción de marcar **duda sobre la gravedad** para dirimencia del Comité (num. 7.2.a), relato objetivo, fecha y hora (o fecha aproximada), lugar y si es urgente | Mod. v3.0 |
| RF-10 | Agregar participantes buscando personas registradas con **filtros por tipo (estudiante o trabajador), grado y sección** —mostrando la lista completa del salón al elegir grado y sección para selección rápida—, y habilitar el registro manual con texto **solo cuando la persona sea externa o no esté identificada**. Indicar papel: *afectado*, *presunto responsable*, *testigo*, *otro* o *por confirmar*. Si un participante tiene un *apoyo o autorización acreditada* vigente, mostrar un aviso discreto a quien gestiona el caso | Mod. v3.0 |
| RF-11 | Adjuntar imágenes (comprimidas en el navegador), PDF o Word de hasta 5 MB a una incidencia o atención | v2.0 |
| RF-30 | Permitir, dentro del mismo formulario de registro de incidencia, dejar constancia opcional de la **intervención o medida inmediata realizada** (contención, amonestación verbal, retiro preventivo de objeto prohibido para entrega a familia/dirección, comunicación a la familia) y, si es **leve y quedó resuelta**, **cerrar la incidencia en el mismo paso** | Nuevo v3.0 |
| RF-12 | Bandeja de trabajo con tres vistas: **Por atender** (urgentes, plazos de 24 h en graves/muy graves, dirimencias de gravedad en 3 días hábiles, reconsideraciones en 5 días hábiles, casos derivados y alertas de reiteración), **Pendientes** (actuaciones por hacer o vencidas, textos por revisar tras anonimización y atenciones sin movimiento en 15 días) y **Todas** (filtros por bimestre, fechas, tipo, ámbito, gravedad, estado, grado, sección y búsqueda por código, participante, lugar o texto) | Mod. v3.0 |
| RF-14 | Corregir datos, tipos, participantes o gravedad, cerrar (si es leve sin atención) o anular una incidencia equivocada, siempre con motivo y guardando los valores anteriores en bitácora | Mod. v3.0 |
| RF-15 | Avisar de inmediato por correo cuando una incidencia es **grave, muy grave o urgente** —enviando aviso tanto a **TOE** como al **Director** para cumplir el plazo de comunicación de 24 horas (num. 8.2)— o cuando requiere dirimencia del Comité. Si falla el envío, mostrar alerta y permitir reenviar | Mod. v3.0 |

### Actuaciones, debido proceso y medidas

| ID | Requisito | Estado |
|---|---|---|
| RF-13 | Registrar actuaciones tipificadas con **campos específicos según su clase**:<br>1. *Intervención inmediata y contención* (8.1)<br>2. *Medida de protección* (5.8: persona protegida y resguardo adoptado)<br>3. *Comunicación o citación a la familia* (9.1: estudiante, familiar, parentesco, medio, fecha de citación y marca de advertencia formal)<br>4. *Versión o descargo* (8.2: declarante, si estuvo acompañado por apoderado, si firmó acta física y relato)<br>5. *Reunión y acta de compromiso / acción reparadora* (5.1, 9.1.b: asistentes, acuerdos verificables y fecha de seguimiento)<br>6. *Medida correctiva* (8.3.1: estudiante, subtipo normativo —amonestación verbal, reparación del daño, restricción supervisada de recreación/extracurriculares o separación temporal del aula con permanencia—, detalle y comunicación a familia)<br>7. *Medida sancionadora* (8.3.2, **solo Director**: estudiante, subtipo —suspensión temporal de 1 a 3 días hábiles con fechas, matrícula condicional o separación definitiva—, causal normativa, criterios de proporcionalidad evaluados según 7.4 y aviso a familia / UGEL)<br>8. *Acompañamiento psicológico, socioemocional o tutoría* (8.3.1: estudiante y modalidad —interna, salud pública o particular—)<br>9. *Pronunciamiento o dirimencia del Comité* (6.2, 7.2.a: acuerdo colegiado o gravedad dirimida)<br>10. *Reconsideración de separación definitiva* (9.2: presentación en 3 días hábiles y resolución fundada por Director y Comité en 5 días hábiles)<br>11. *Derivación externa* (7.5, 8.3.1: Comisaría/Policía, Fiscalía, Centro de salud, CEM, DEMUNA, UGEL, SOA; N.° de oficio; indicador de infracción penal y cierre opcional) | Mod. v3.0 |
| RF-31 | **Sugerir medidas y recordar el debido proceso sin trabar el registro:** al evaluar un caso o registrar una medida, mostrar las **medidas correctivas o sancionadoras que contempla el DS N.° 021-2026-MINEDU** (num. 8.3.1 y 8.3.2) según la gravedad del hecho y el historial del estudiante en el bimestre y el año (siempre como sugerencia editable, nunca automática). En medidas sancionadoras, ofrecer chips opcionales para los criterios de proporcionalidad (`7.4`) y mostrar un **aviso visible** si aún falta el descargo del estudiante (permitiendo registrarlo ahí mismo o indicar brevemente el motivo si no pudo recibirse) | Nuevo v3.0 |

### Atenciones e informes formales

| ID | Requisito | Estado |
|---|---|---|
| RF-16 | Abrir una atención agrupando una o varias incidencias relacionadas, y vincular otras solo como referencia contextual | v2.0 |
| RF-17 | Ver el expediente completo de la atención: resumen de estado y plazos, incidencias y sus tipos, participantes agrupados, línea de tiempo de actuaciones y adjuntos | Mod. v3.0 |
| RF-18 | Derivar la atención al Comité de Gestión del Bienestar (para casos muy graves, dirimencia de gravedad o reconsideración), o devolverla a TOE si se determina gravedad leve o grave, con motivo | Mod. v3.0 |
| RF-19 | Cerrar la atención con motivo y resultado resolviendo pendientes, o reabrirla (por cierre erróneo o por solicitud de reconsideración dentro del plazo legal) | Mod. v3.0 |
| RF-20 | Imprimir o guardar en PDF una incidencia, una atención o un perfil en **formato de acta/ficha institucional con bloques de firma** (personal que registra, estudiante, madre/padre/apoderado y dirección/TOE). Incluir tres modos: *Informe institucional completo*, **Copia para apoderado de un estudiante específico** (muestra los datos de ese estudiante y oculta automáticamente los nombres de los demás menores involucrados, num. 8.2) y *Ocultar todos los nombres*. Habilitar al docente autor la impresión de sus faltas leves | Mod. v3.0 |

### Asistencia, tardanzas y reiteración normativa

| ID | Requisito | Estado |
|---|---|---|
| RF-21 | Pasar lista diaria por sección: todos aparecen presentes y se marcan ausentes y tardanzas. Mostrar qué secciones faltan en el día | v2.0 |
| RF-22 | Registrar tardanzas en la puerta con buscador filtrable por grado y sección, hora y motivo, **mostrando en pantalla cuántas tardanzas injustificadas acumula el estudiante en el bimestre actual** para advertir oportunamente a la familia antes de superar las tres (num. 7.3.1.d) | Mod. v3.0 |
| RF-23 | Corregir días anteriores y marcar faltas o tardanzas como justificadas | v2.0 |
| RF-24 | Matriz mensual por sección con estados diarios y totales, lista para transcribir a SIAGIE e imprimible en A4 | v2.0 |
| RF-25 | Mostrar en **Por atender** las alertas automáticas de reiteración y escalamiento según el DS 021-2026-MINEDU:<br>• **3 tardanzas injustificadas en el bimestre** (aviso preventivo para comunicar a la familia) y **4 o más (> 3) en el bimestre** (alerta de falta grave, 7.3.1.d, indicando si consta comunicación previa).<br>• **3 o más faltas leves disciplinarias en el bimestre** (8.3.2.a) o **en el año escolar** (7.3.1.b, reincidencia grave, indicando cuántas tienen comunicación a familia).<br>• **2 suspensiones temporales en el año** (8.3.2.b, evaluar matrícula condicional) y **3 suspensiones en el año** (8.3.2.c, evaluar separación definitiva).<br>• Reiteraciones específicas configuradas por tipo (inasistencias o estudiante *afectado* varias veces) | Mod. v3.0 |

### Estadísticas, interfaz y datos personales

| ID | Requisito | Estado |
|---|---|---|
| RF-26 | Estadísticas institucionales filtrables por **año, bimestre, mes, grado y sección**: incidencias por tipo, ámbito y gravedad; distribución por día y hora; atenciones por instancia y estado; medidas correctivas, sancionadoras y compromisos; reincidencias; asistencia comparada por sección y periodo | Mod. v3.0 |
| RF-27 | Página pública con la política de privacidad actualizada | v2.0 |
| RF-28 | Anonimizar a una persona (limpiando también los datos estructurados de actuaciones y bitácora) y listar a quienes cumplieron el plazo de conservación | Mod. v3.0 |
| RF-33 | Interfaz de usuario institucional renovada: jerarquía visual clara, insignias semánticas de gravedad/estado/plazos, formularios guiados por bloques, expediente con línea de tiempo de actuaciones y navegación cómoda tanto en escritorio como en celular | Nuevo v3.0 |

## 3. Reglas de negocio

| ID | Regla |
|---|---|
| RN-01 | Para registrar una incidencia solo son obligatorios al menos un tipo, la gravedad y el relato objetivo de los hechos (sin calificativos ni diagnósticos, num. 8.2). Lo desconocido se deja vacío |
| RN-02 | Siempre se emplea «presunto responsable» al registrar participantes |
| RN-03 | **Estados de incidencia:** `registrada`, `en_atencion`, `cerrada`, `anulada`. Una falta leve puede cerrarse sin abrir atención (incluso en el mismo acto de registro si ya se aplicó la medida inmediata) |
| RN-04 | **Competencia en leves (IX.a):** el autor gestiona sus incidencias leves mientras no estén en una atención (aplica medidas correctivas, registra comunicación a familia y descargo, imprime acta para firma y cierra o anula). En graves y muy graves puede agregar la intervención inmediata o actuaciones propias, pero no cerrarlas |
| RN-05 | Nada se borra en la operación diaria: lo erróneo se anula con motivo y deja de contar en alertas, resúmenes de conducta y estadísticas |
| RN-06 | Cada participante conserva el grado y la sección que tenía en la fecha del hecho |
| RN-07 | **Competencia en graves y muy graves (6.1, 6.2, IX.b):** TOE instruye y da seguimiento operativo a las atenciones leves y graves; el **Director** también puede intervenir y gestionar atenciones graves (además de las muy graves del Comité), y **solo el Director** (o el Comité en su reemplazo por RN-11) puede dictar **medidas sancionadoras** (8.3.2). Las atenciones muy graves, las dirimencias de gravedad (7.2.a) y las reconsideraciones de expulsión (9.2) están a cargo del **Comité de Gestión del Bienestar** |
| RN-08 | Una incidencia pertenece como objeto principal a una sola atención, pero puede vincularse como referencia en varias. Si ocurre un hecho nuevo tras un cierre, se abre otra atención (salvo la reapertura por reconsideración del num. 9.2) |
| RN-09 | Al cerrar una atención se resuelven o descartan explícitamente las actuaciones pendientes tanto de la atención como de sus incidencias. Una derivación realizada (ej. a Fiscalía en violencia familiar) permite cerrar la atención local en el mismo paso |
| RN-10 | **Conflicto de interés (6.2):** el trabajador que figura como participante en un caso, salvo como testigo, no puede verlo, gestionarlo ni recibir avisos sobre él (solo conserva lectura de lo que él mismo registró). Nadie consulta su propio perfil disciplinario |
| RN-11 | **Suplencia por conflicto:** si el Director está implicado en un caso, actúan y registran los demás integrantes habilitados del Comité de Gestión del Bienestar. Si todo TOE está implicado, el caso pasa directamente al Comité |
| RN-12 | Un solo estado de asistencia por estudiante y día. Quien llega tarde pasa de ausente a tardanza, y pasar lista después no sobrescribe una tardanza ya registrada |
| RN-13 | **Sin sanciones automáticas (Regl. LPDP art. 87 y DS 021-2026 num. 7.4):** las alertas de reincidencia y las **sugerencias de medidas correctivas/sancionadoras** solo orientan con los datos objetivos (incluyendo si hubo comunicación previa a la familia). La autoridad competente decide siempre qué medida aplicar |
| RN-14 | **Avisos reservados y plazo de 24 h (8.2):** los correos nunca incluyen nombres ni relatos, solo código, gravedad, etiqueta de plazo y enlace. En casos **graves, muy graves o urgentes** se avisa simultáneamente a **TOE y al Director**; en derivaciones, dirimencias o reconsideraciones del Comité, al **Director y miembros del Comité** (excluyendo implicados según RN-10/RN-11) |
| RN-15 | **Separación entre disciplina y protección:** los tipos de ámbito *Protección y bienestar* nunca suman como faltas disciplinarias del estudiante ni perjudican su resumen bimestral de conducta |
| RN-16 | **Debido proceso ágil (8.2):** al registrar una medida sancionadora el sistema recuerda si falta la versión/descargo del estudiante (mostrando una advertencia visible y permitiendo marcar brevemente si la familia/estudiante no concurrió pese a citación), sin crear bloqueos burocráticos que obliguen a salir y volver a llenar pantallas |
| RN-17 | **Plazos normativos en días hábiles:** 24 horas para comunicar faltas graves o muy graves a dirección (8.2); 3 días hábiles para que el Comité dirima dudas de gravedad (7.2.a); 3 días hábiles para solicitar reconsideración de separación definitiva y 5 días hábiles para resolverla (9.2); máximo 3 días hábiles de suspensión temporal (8.3.2.a) |
| RN-18 | **Prohibiciones expresas (Cap. X):** el sistema solo ofrece medidas correctivas y sancionadoras permitidas por el DS 021-2026-MINEDU y recuerda en el módulo de puerta/tardanzas que está prohibido impedir el ingreso del estudiante por tardanza, inasistencia o presentación personal (num. 10.4) |
| RN-19 | **Mínima fricción (anti-burocracia):** cada usuario ve en los desplegables solo las actuaciones que le corresponden según su rol y el tipo de caso (ej. un docente en una leve ve 4–5 opciones cotidianas, no los 11 trámites legales). Los campos de apoyo (descargo, criterios `7.4`, acompañamiento) usan valores por defecto y controles de un toque para que el registro diario nunca sea engorroso |

## 4. Permisos por función

| Capacidad | Docente | Auxiliar | Otro directivo | TOE | Comité ¹ | Director |
|---|---|---|---|---|---|---|
| Registrar incidencias (con medida inmediata opcional) | Sí | Sí | Sí | Sí | Sí | Sí |
| Gestionar, cerrar e imprimir sus propias faltas leves sin atención | Sí | Sí | Sí | Sí | Sí | Sí |
| Ver incidencias | Propias | Propias | Propias | Todas | Propias y de sus casos | Todas |
| Ver atenciones | No | No | No | Todas | Las del Comité | Todas |
| Gestionar atenciones a cargo de TOE (leves y graves) | No | No | No | Sí | Solo si no hay TOE ni Director (RN-11) | **Sí** (en graves y medidas IX.b) |
| Gestionar atenciones del Comité (muy graves, dirimencias, reconsideraciones) | No | No | No | No | Solo RN-11 | Sí |
| Dictar **medidas sancionadoras** (8.3.2: suspensión, matrícula condicional, expulsión) | No | No | No | No | Solo RN-11 | **Sí (exclusivo)** |
| Ver perfiles con historial y resumen bimestral de conducta | No | No | No | Sí | De sus casos | Sí |
| Escribir anotaciones (incl. apoyos acreditados) | No | No | No | Sí | No | Sí |
| Imprimir informes / copias para apoderado ocultando terceros | Sus leves | Sus leves | Sus leves | De lo que gestiona | Solo RN-11 | Todas las que gestiona |
| Pasar lista y registrar tardanzas | No | Sí | No | No | No | No |
| Ver asistencia y matriz mensual | No | Sí | No | Sí | No | Sí |
| Ver estadísticas institucionales | No | No | Sí | **Sí** ² | Sí | Sí |

¹ Docente y auxiliar designados en el Comité de Gestión del Bienestar; suma permisos a su función base.
² Se habilita también a TOE consultar estadísticas agregadas para sus informes de convivencia y tutoría, manteniendo el filtro RN-10 y cero datos nominales.

**Administrador** (subdirección): usuarios, personas, importación Excel, tipos de incidencia, calendario de bimestres, bitácora y anonimización. Por separación de funciones no accede a relatos, atenciones ni historiales salvo los que correspondan a su función directiva ordinaria. El Director también consulta la bitácora.

## 5. Cumplimiento del DS N.° 021-2026-MINEDU en el sistema

Solo las disposiciones de los Lineamientos que impactan en el registro, flujo, reglas o reportes del software:

| Disposición del DS N.° 021-2026-MINEDU | Numeral | Cómo lo resuelve el sistema |
|---|---|---|
| Rol del Comité de Gestión del Bienestar sin conflictos de interés | Disp. Modif., 5.5, 6.2 | Instancia *Comité de Gestión del Bienestar*, bloqueo automático RN-10 y suplencia RN-11 |
| Nota de conducta vigesimal (0–20) y sustento descriptivo por periodo | 5.7 | Resumen bimestral objetivo en el perfil del estudiante (RF-32) y calendario de bimestres (RF-29) |
| Medidas de protección obligatorias para presunta víctima, denunciante y testigos | 5.8 | Actuación específica *Medida de protección* con persona protegida (RF-13) y ámbito *Protección* (RN-15) |
| Reincidencia dentro del año escolar con advertencia previa a estudiante/familia | 5.13, 7.3.1.b | Marca `comunicadoFamilia` en actuaciones y alertas anuales/bimestrales que indican si hubo comunicación previa (RF-25) |
| Facultad exclusiva del directivo para suspender o separar, y medidas en graves/muy graves | 6.1, 8.3.2, IX.b | Permiso exclusivo del Director para *Medida sancionadora* y acceso de gestión a casos graves (RN-07) |
| Facultad del docente de corregir faltas leves y comunicar formalmente a la familia | 6.3, IX.a, 9.1.a | Medida inmediata y cierre en un paso al registrar leves (RF-30), gestión e impresión por el autor (RN-04, RF-20) |
| Acreditación de productos de apoyo o dispositivos por salud o discapacidad | 6.6, 6.9, 7.3.1.c, 10.3 | Clase de anotación *Apoyo o autorización acreditada* (RF-08) con aviso discreto en el caso (RF-10), sin datos clínicos |
| Duda sobre gravedad: dirimencia por el Comité en máximo 3 días hábiles | 7.2.a | Marca *Duda sobre la gravedad* al registrar (RF-09), actuación de dirimencia y contador de 3 días hábiles en *Por atender* |
| Tipificación completa de faltas leves, graves (`a`–`j`) y muy graves (`a`–`r`) y concurrencia de conductas | 6.7, 7.1, 7.3.1, 7.3.2 | Catálogo inicial completo con código normativo (Anexo) y selección de **múltiples tipos** por incidencia (RF-09) |
| Tardanza reiterada: más de 3 injustificadas en el mismo bimestre con aviso previo es falta grave | 7.3.1.d | Contador bimestral al registrar tardanza en puerta (RF-22) y alertas a la 3.ª (preventiva) y 4.ª tardanza (RF-25) |
| Criterios obligatorios de proporcionalidad y gradación | 7.4 | Sugerencia de medidas y chips rápidos de criterios en *Medida sancionadora* (RF-31) |
| Comunicación inmediata a Comisaría o Fiscalía ante presunta infracción penal y remisión SOA/CJDR | 7.5 | Tipo *Derivación* con indicador penal y entidades Comisaría/Policía, Fiscalía y SOA/Centros Juveniles (RF-13) |
| Intervención inmediata y registro formal objetivo con firma, fecha, hora, lugar y testigos | 8.1, 8.2 | Ayuda en relato objetivo, registro de acción inmediata (RF-30), papel *Testigo* y ficha imprimible con firmas (RF-20) |
| Comunicación al director en no más de 24 horas en faltas graves o muy graves | 6.3, 8.2 | Correo inmediato a Director y TOE en toda grave/muy grave (RF-15) e indicador visual de plazo de 24 h (RF-12) |
| Versión/descargo del estudiante y/o apoderado firmada y previa a la medida | 8.2 | Actuación *Versión o descargo* con control de acompañamiento familiar y verificación previa a sanciones (RF-13, RF-31) |
| Copia del registro para la familia resguardando datos personales de otros estudiantes | 8.2 | Modo de impresión *Copia para apoderado de [Estudiante]* que conserva sus datos y anonimiza a los demás menores (RF-20) |
| Catálogo cerrado de medidas correctivas y sancionadoras (suspensión máx. 3 días, matrícula condicional, expulsión y aviso a UGEL) | 8.3.1, 8.3.2 | Subtipos cerrados en *Medida correctiva* y *Medida sancionadora*, tope de 3 días hábiles, causales y check de aviso a UGEL |
| Reconsideración de separación definitiva (3 días hábiles para pedirla, 5 para resolverla con el Comité) | 9.2 | Actuación *Reconsideración*, reapertura controlada y seguimiento del plazo de 5 días hábiles en bandeja |
| Prohibición de castigo físico/humillante y de impedir el ingreso por tardanza o presentación | 10.1–10.4 | Catálogo sin sanciones prohibidas y nota visible en registro de tardanzas (RN-18) |

## 6. Protección de datos personales (Ley N.° 29733 y DS N.° 016-2024-JUS)

| Exigencia | Norma | En el sistema |
|---|---|---|
| Control de accesos por función y revisión cada 6 meses | Regl. 46.1 | RF-01, RF-02, RF-04 |
| Registro de ingresos, consultas, impresiones y cambios conservado 2 años | Regl. 46.3 | Bitácora y limpieza programada en copia semanal |
| Evitar copias no autorizadas y exposición en correos personales | Regl. 46.4 | RN-14 (correos sin datos del caso) y sin exportación masiva nominal |
| Resguardo de terceros al entregar copias del registro a padres | Ley 28, DS 021-2026 num. 8.2 | RF-20 (ocultamiento selectivo de los demás estudiantes) |
| Minimización de datos sensibles de salud o familia | Ley 28.3, Regl. 133.6 | No se importan enfermedades ni diagnósticos; los apoyos (6.9) solo registran el ajuste o autorización |
| Copia de respaldo semanal cifrada y prueba semestral de restauración | Regl. 51, 52 | HTTPS + GitHub Actions privado |
| Transparencia, acceso (20 días hábiles), rectificación y cancelación (10 días) | Ley 18, Regl. 69, 78 | RF-27, RF-20, RF-06, RF-14, RF-28 (incluye limpieza de JSONB en actuaciones y bitácora) |
| Sin decisiones ni sanciones automatizadas | Regl. 87 | RN-13 |

## 7. Requisitos no funcionales

| ID | Requisito |
|---|---|
| RNF-01 | **Adaptable y ágil:** funciona con comodidad desde celulares de 360 px hasta monitores de escritorio. Registrar una falta leve con medida inmediata y cierre, o pasar lista de un salón, toma menos de 1 minuto |
| RNF-02 | **Rendimiento:** pantallas en menos de 2 segundos con el servidor activo; primer acceso tras inactividad en Render gratuito, menos de 60 segundos |
| RNF-03 | **Resiliencia en formularios:** si falla la conexión al guardar, no se pierde nada de lo escrito ni seleccionado |
| RNF-04 | **Localización:** español claro de Perú, fechas `dd/mm/aaaa`, zona horaria `America/Lima`, orden alfabético español (`Ñ` después de `N`, sin sesgo por tildes) |
| RNF-05 | **Seguridad en servidor:** todos los permisos, reglas de competencia y filtros de conflicto de interés se validan en el servidor y en SQL |
| RNF-06 | **Higiene de repositorio:** ningún dato real ni clave entra jamás a Git ni a las pruebas |
| RNF-07 | **Calidad visual e interfaz cohesiva:** diseño institucional limpio con Tailwind CSS (sin librerías externas de componentes), contraste accesible WCAG AA, insignias semánticas consistentes, navegación móvil dedicada y vistas de impresión limpias en hoja A4 |

## 8. Adecuaciones respecto de la versión 2.0 y la entrevista inicial

| Aspecto en v2.0 / Entrevista | Cómo queda en v3.0 | Motivo |
|---|---|---|
| Un solo tipo por incidencia | Uno o varios tipos por incidencia, con gravedad sugerida por el más grave | Un mismo hecho suele combinar varias conductas tipificadas (ej. agresión + uso de celular) |
| 14 tipos genéricos sin separar violencia sufrida de faltas | Catálogo completo del DS 021-2026 separado en *Disciplina* y *Protección* | Cumplir la tipificación oficial y evitar que víctimas de violencia familiar o escolar figuren con faltas |
| Buscador de participantes solo por 3 letras, mezclado | Filtro por estudiante/personal y por grado y sección (listando el salón completo), y texto manual solo para externos | En salones con apellidos frecuentes o cuando el docente solo ubica el aula, elegir de la lista del salón evita errores y ahorra tiempo |
| Sin acción inmediata al registrar la incidencia | Bloque opcional de intervención/medida inmediata y cierre directo de leves en el formulario de registro | Estaba previsto en la entrevista y lo exige el num. 8.1/8.2; evita tres pasos separados para faltas cotidianas |
| Actuaciones planas con los mismos campos | Actuaciones con campos propios **filtradas según rol y caso** (el docente solo ve las 4–5 cotidianas; los trámites colegiados solo aparecen a TOE/Director/Comité) | Ofrece el debido proceso del DS 021-2026 sin abrumar al personal diario con formularios innecesarios |
| Sin orientación de qué medida corresponde | **Sugerencia automática (no vinculante)** de medidas correctivas y sancionadoras según gravedad e historial (`8.3.1`, `8.3.2`) | Ayuda al docente, TOE y Director a aplicar el reglamento con coherencia sin memorizar el decreto |
| Director bloqueado en casos graves cuando hay TOE, y correo de graves solo a TOE | Correo de graves y muy graves a Director y TOE (plazo 24 h); TOE instruye graves y el Director también puede intervenir y es el único que dicta sanciones | El DS 021-2026 (6.1, 8.2, 8.3.2, IX.b) exige avisar a dirección en ≤ 24 h y reserva al Director las medidas en graves/muy graves y toda sanción |
| Alertas solo en ventanas móviles de N días | Calendario de 4 bimestres + alertas normativas por bimestre y año escolar | El DS 021-2026 mide tardanzas (>3) y suspensión por leves (3) por **bimestre**, y reincidencia (3+ leves) y suspensiones (2 o 3) por **año escolar** |
| Ocultar nombres borraba a todos por igual al imprimir | Modo *Copia para apoderado de [Estudiante]* con bloques de firma, habilitado también al docente autor en sus leves | El num. 8.2 ordena entregar copia firmada a la familia solicitante resguardando únicamente los datos de los *demás* estudiantes |

## 9. Por confirmar con la dirección y subdirección

No detiene la adecuación; sin indicación distinta, el sistema opera con la propuesta y permite ajustarlo desde *Administración*:

| ID | Pregunta | Propuesta en el sistema |
|---|---|---|
| C-01 | El sistema interno no reemplaza los reportes obligatorios en SíseVe cuando hay violencia escolar. ¿Está claro en el protocolo interno? | Recordatorio contextual al registrar casos de violencia o acoso escolar |
| C-02 | ¿Cuáles son las fechas exactas de los 4 bimestres del año escolar 2027? | Fechas estándar MINEDU (marzo–mayo, mayo–julio, agosto–octubre, octubre–diciembre), editables en *Administración* |
| C-03 | ¿TOE también consultará las estadísticas agregadas para sus informes de convivencia? | Sí (sin nombres y respetando conflicto de interés) |
| C-04 | ¿Plazo de conservación antes de anonimizar? | 5 años desde el último año de matrícula del estudiante |
| C-05 | ¿Aprobación escrita del uso de cuentas Google del personal y texto de política de privacidad? | Pendiente de firma por dirección antes de importar datos reales |

## Anexo. Catálogos iniciales (Versión 3.0)

### A.1 Tipos de incidencia iniciales

Administrables desde la aplicación. Los códigos entre paréntesis refieren al DS N.° 021-2026-MINEDU.

#### Ámbito: Disciplina — Faltas leves (num. 6.7, 6.10, 7.1.a, 7.2)

| Tipo | Código | Urgente | Alerta propia |
|---|---|---|---|
| Higiene, uniforme, presentación personal o accesorios prohibidos | `6.7` | No | — *(suma al conteo bimestral/anual de leves)* |
| Incumplimiento de tareas o deberes académicos | `7.1.a` | No | — *(suma al conteo bimestral/anual de leves)* |
| Interrupción de clase o incumplimiento de normas del aula | `7.1.a` | No | — *(suma al conteo bimestral/anual de leves)* |
| Otra falta leve prevista en el Reglamento Interno | `7.2` | No | — *(suma al conteo bimestral/anual de leves)* |

#### Ámbito: Disciplina — Faltas graves (num. 7.3.1)

| Tipo | Código | Urgente | Alerta propia |
|---|---|---|---|
| Daño a la propiedad o mobiliario escolar (sin vandalismo grave) | `7.3.1.a` | No | 2 en el año |
| Reincidencia en faltas leves (3 o más en el año con aviso previo) | `7.3.1.b` | No | Automática por acumulación de leves |
| Uso indebido de teléfono móvil o dispositivo electrónico sin autorización | `7.3.1.c` | No | 2 en el bimestre |
| Tardanza reiterada injustificada (más de 3 en el bimestre con aviso previo) | `7.3.1.d` | No | Automática: > 3 tardanzas en el bimestre |
| Agresión física leve sin lesión o agresión psicológica | `7.3.1.e` | No | 2 en el año |
| Posesión o consumo de sustancias prohibidas (sin comercialización) | `7.3.1.f` | Sí | — |
| Presentación de justificativos simples adulterados | `7.3.1.g` | No | — |
| Conductas contra la intimidad, dignidad o integridad (amenazas, humillación, divulgación) | `7.3.1.h` | No | 2 en el año |
| Incitación a conductas peligrosas, retos virales o apuestas | `7.3.1.i` | Sí | — |
| Atentar contra la imagen institucional de la comunidad educativa | `7.3.1.j` | No | — |

#### Ámbito: Disciplina — Faltas muy graves (num. 7.3.2)

| Tipo | Código | Urgente |
|---|---|---|
| Actos de odio o apología a la violencia | `7.3.2.a` | No |
| Actos de discriminación | `7.3.2.b` | No |
| Actos de connotación sexual, acoso o violencia sexual | `7.3.2.c` | Sí |
| Acoso escolar reiterado o concertado (bullying o ciberbullying) | `7.3.2.d` | Sí |
| Alteración violenta del orden o toma de instalaciones | `7.3.2.e` | Sí |
| Daño intencional grave, sabotaje o destrucción de infraestructura | `7.3.2.f` | No |
| Extorsión, coacción, cobro de cupos o bautizos escolares | `7.3.2.g` | Sí |
| Falsa denuncia, difamación u obstrucción de la labor docente | `7.3.2.h` | No |
| Falsificación o alteración de documentos oficiales o públicos | `7.3.2.i` | No |
| Difusión no autorizada de datos personales sensibles | `7.3.2.j` | No |
| Fraude en evaluaciones por medios físicos o tecnológicos | `7.3.2.k` | No |
| Organización o captación para actividades delictivas, pandillaje o apuestas | `7.3.2.l` | Sí |
| Promoción, facilitación o comercialización de sustancias prohibidas | `7.3.2.m` | Sí |
| Portar, exhibir o usar armas, réplicas u objetos punzocortantes | `7.3.2.n` | Sí |
| Suplantación de identidad en redes o plataformas virtuales | `7.3.2.o` | No |
| Tenencia, fabricación o uso de artefactos incendiarios o explosivos | `7.3.2.p` | Sí |
| Grabación o difusión de imágenes o audios que vulneren la intimidad | `7.3.2.q` | Sí |
| Hurto o robo de bienes patrimoniales | `7.3.2.r` | No |

#### Ámbito: Protección, bienestar y permanencia (no constituyen falta del estudiante afectado)

| Tipo | Gravedad de atención | Urgente | Alerta propia |
|---|---|---|---|
| Inasistencias reiteradas sin justificar | Leve | No | 3 faltas en 30 días / 5 en el bimestre |
| Situación de riesgo socioemocional o de salud | Grave | Sí | — |
| Violencia de trabajador hacia estudiante | Muy grave | Sí | — |
| Violencia familiar o en el hogar hacia estudiante | Muy grave | Sí | — |

### A.2 Tipos de actuación y sus campos específicos

| Tipo | Quién la registra | Campos específicos principales (además de fecha, descripción y estado) |
|---|---|---|
| Intervención inmediata y contención (`8.1`) | Cualquier autor / gestor | Acción inmediata adoptada |
| Medida de protección (`5.8`) | Autor / TOE / Director | Persona protegida, medidas de resguardo |
| Comunicación o citación a la familia (`9.1`) | Autor (en leves) / TOE / Director | Estudiante, familiar contactado, parentesco, medio, fecha/hora de citación, marca de advertencia formal |
| Versión o descargo (`8.2`) | Autor (en leves) / TOE / Director | Declarante (estudiante o apoderado), si estuvo acompañado por su apoderado, si se firmó en físico |
| Reunión y acta de compromiso / acción reparadora (`5.1`, `9.1.b`) | Autor (en leves) / TOE / Director | Estudiante, asistentes, acuerdos/acción reparadora, fecha de verificación |
| Medida correctiva (`8.3.1`) | Autor (en leves) / Director o TOE (en graves) | Estudiante, subtipo (*Amonestación verbal*, *Reparación del daño*, *Restricción supervisada de recreación/extracurriculares*, *Separación temporal del aula con permanencia*), duración/detalle, comunicación a familia |
| Medida sancionadora (`8.3.2`) | **Solo Director** (o Comité por RN-11) | Estudiante, subtipo (*Suspensión temporal 1–3 días hábiles* con inicio y fin, *Matrícula condicional*, *Separación definitiva*), causal normativa, criterios de proporcionalidad (`7.4`), comunicación a familia y comunicación a UGEL (en expulsión) |
| Acompañamiento psicológico / tutoría (`8.3.1`) | TOE / Director | Estudiante, modalidad (*Interno IE*, *Establecimiento de salud público*, *Particular asumido por familia*) |
| Pronunciamiento o dirimencia del Comité (`6.2`, `7.2.a`) | Director (o Comité por RN-11) | Clase (*Dirimencia de gravedad*, *Acuerdo colegiado*), gravedad determinada, integrantes participantes |
| Reconsideración (`9.2`) | Director (con el Comité) | Etapa (*Solicitud de la familia* / *Resolución*), solicitante, fallo (*Fundada* / *Infundada*) y medida resultante |
| Derivación externa (`7.5`, `8.3.1`) | TOE / Director | Entidad (*Comisaría / Policía*, *Fiscalía*, *Centro de salud*, *CEM*, *DEMUNA*, *UGEL*, *SOA / Centros Juveniles*, *Otra*), N.° de documento, indicador de presunta infracción penal, opción de cierre local |

### A.3 Listas auxiliares

- **Motivos de tardanza:** Salud, Transporte, Familiar, Se quedó dormido, Clima, Otros.
- **Lugares:** Aula, Patio, Servicios higiénicos, Pasillos, Entrada, Laboratorio / AIP, Alrededores del colegio, Redes o entorno virtual, Hogar, Otro.
- **Bimestres por defecto (editables por año):** I Bimestre (marzo–mayo), II Bimestre (mayo–julio), III Bimestre (agosto–octubre), IV Bimestre (octubre–diciembre).

### A.4 Tabla de sugerencia de medidas (DS N.° 021-2026-MINEDU, num. 8.3)

Orientativa: el sistema la muestra como apoyo junto a la decisión humana, nunca la aplica sola.

| Situación objetiva | Medida(s) sugerida(s) | Sustento |
|---|---|---|
| **Falta leve** (sin reincidencia) | Correctiva: amonestación verbal, reparación del daño, restricción supervisada de recreación o separación temporal del aula con permanencia. Comunicar a la familia | `8.3.1`, `9.1.a`, `IX.a` |
| **3 faltas leves en el bimestre** | Evaluar **suspensión temporal** (máx. 3 días hábiles) + acompañamiento y comunicación a la familia | `8.3.2.a` |
| **3+ faltas leves en el año** (con aviso previo) | Reclasiﬁcar/atender como **reincidencia grave** (`7.3.1.b`); evaluar medida correctiva o suspensión temporal (1–3 días hábiles) | `7.3.1.b`, `8.3.2.a` |
| **Falta grave** (primera vez o >3 tardanzas injustificadas en el bimestre) | Medidas de protección (si aplica), medidas correctivas y/o **suspensión temporal** (máx. 3 días hábiles). Reunión y compromisos con la familia | `7.3.1.d`, `8.3.1`, `8.3.2.a`, `9.1.b` |
| **2 suspensiones acumuladas en el año** (o reiteración anual sin compromiso) | Evaluar **matrícula condicional** y acompañamiento socioemocional | `8.3.2.b` |
| **Falta muy grave** | Medidas de protección inmediatas, derivación al **Comité de Gestión del Bienestar**; evaluar suspensión temporal (1–3 días hábiles) o **separación definitiva (expulsión)** con aviso a UGEL si procede; derivar a Comisaría/Fiscalía si es presunta infracción penal | `7.5`, `8.3.2.a/c`, `9.2` |
| **3 suspensiones acumuladas en el año** | Evaluar **separación definitiva (expulsión)** con comunicación a la familia y UGEL (sujeta a reconsideración en 3 días hábiles) | `8.3.2.c`, `9.2` |
