# Guía de uso y mantenimiento (Versión 3.0 — DS N.° 021-2026-MINEDU)

**Proyecto:** Sistema de convivencia, asistencia e incidencias escolares  
**Institución:** I. E. Ejemplo  
**Dirección:** https://tu-instancia.onrender.com

Se ingresa con la cuenta de Google registrada por subdirección. La sesión se cierra sola tras 60 minutos sin actividad. Si la página tarda hasta un minuto la primera vez del día, basta esperar: el servidor gratuito se reactiva automáticamente.

---

## 1. Para todo el personal

### Registrar una incidencia (`/incidencias/nueva`)

1. **Clasificación (uno o varios tipos):** las pestañas separan *Faltas leves* (abierta por defecto para el día a día), *Faltas graves*, *Muy graves* y *Protección y bienestar*. Puedes marcar varios tipos a la vez; el sistema sugiere la gravedad más alta. Si dudas de la gravedad, marca *«Tengo duda sobre la gravedad»* para que dirima el Comité de Gestión del Bienestar en 3 días hábiles (`7.2.a`).
2. **Personas involucradas:** filtra por *Estudiantes* o *Personal*. Al elegir **Grado** y **Sección**, se muestra la lista completa del salón para seleccionar alumnos con un toque sin necesidad de escribir. Usa *«Persona externa o sin identificar»* solo para quien no esté en el padrón. Siempre se registra como *presunto* responsable hasta escuchar su versión.
3. **Hechos:** redacta lo observado de manera objetiva, sin calificativos. Si el caso implica violencia escolar o hacia un estudiante, recuerda que este registro interno **no reemplaza** el reporte obligatorio en el portal **SíseVe**.
4. **Acción inmediata y cierre en un paso:** en faltas **leves**, puedes elegir ahí mismo la medida correctiva aplicada (`8.3.1`), marcar si se avisó a la familia y activar **«Ya quedó resuelta con esta medida: registrar y cerrar en un solo paso»**.

### Bandeja de trabajo (`/`)

- **Por atender:** incidencias que esperan decisión (las urgentes y con plazo de 24 h primero), casos derivados y **alertas normativas de reiteración**.
- **Pendientes:** actuaciones programadas (*Vencidas*, *Para hoy*, *Próximas*), atenciones sin movimiento en 15 días y textos por revisar tras una anonimización.
- **Todas:** buscador general con filtros por **bimestre**, **ámbito** (*Disciplina* / *Protección*), tipo, gravedad, estado, grado, sección y rango de fechas.

### Impresión en hoja A4 y entrega de copia a padres (`num. 8.2`)

Quien gestiona un caso —y también el docente o auxiliar autor en sus propias faltas leves— dispone de una barra de impresión con tres opciones:
- **Informe institucional completo:** para archivo interno.
- **Copia para apoderado de [Estudiante]:** conserva los datos de ese estudiante y del personal del colegio, pero reserva automáticamente el nombre, aula y datos familiares de cualquier otro estudiante involucrado. Antes de entregar la hoja, verifica que el relato libre no mencione por nombre a otros menores.
- **Ocultar todos los nombres:** reserva general de identidad.

La hoja A4 incluye automáticamente los cuatro recuadros de firma exigidos por el numeral `8.2` (*Personal que registra*, *Estudiante*, *Madre/padre o apoderado* y *Dirección / TOE*).

---

## 2. Auxiliares de educación

- **Pasar lista por sección (`/asistencia`):** todos inician presentes; solo marca ausentes o tardanzas y guarda.
- **Tardanza en puerta (`/asistencia/tardanza`):**
  - **Prohibición expresa (`num. 10.4`):** nunca se impide ni restringe el ingreso del estudiante al colegio por tardanza, inasistencia o presentación personal.
  - Al seleccionar al estudiante (por nombre o salón), la pantalla muestra cuántas tardanzas injustificadas lleva en el **bimestre actual**: a la **3.ª** indica avisar formalmente a la familia, y desde la **4.ª** alerta a TOE por posible falta grave (`7.3.1.d`).
- **Matriz mensual (`/asistencia/matriz`):** lista para transcribir a SIAGIE o imprimir en A4.

---

## 3. Coordinación de Tutoría (TOE)

- **Alertas normativas orientativas:** el sistema avisa automáticamente por:
  - 3 tardanzas injustificadas en el bimestre (aviso preventivo a familia) y 4 o más (`7.3.1.d`).
  - 3 o más faltas leves disciplinarias en el bimestre (`8.3.2.a`) o en el año escolar (`7.3.1.b`), indicando cuántas tienen comunicación previa a la familia. Los casos de *Protección y bienestar* **nunca** suman como faltas (`RN-15`).
  - 2 suspensiones temporales en el año (`8.3.2.b`, evaluar matrícula condicional) o 3 suspensiones (`8.3.2.c`, evaluar separación definitiva).
  - Repeticiones configuradas por tipo (en días, bimestre o año).
- **Expedientes de atención (`/atenciones`):** agrupan una o varias incidencias relacionadas, muestran indicadores de plazo (`24 h`, `3 días` de dirimencia, `5 días` de reconsideración) y ofrecen el **panel orientativo de medidas sugeridas** según gravedad e historial (`8.3.1` y `8.3.2`).
- **Perfil del estudiante (`/personas/[id]`):** incluye la tabla de **Resumen de conducta por bimestre (`I` a `IV` y `Total anual`)** como insumo objetivo para la nota de conducta (`5.7`), además de anotaciones de *Reconocimiento* y *Apoyo o autorización acreditada* (`6.9`, sin consignar diagnósticos médicos).
- **Estadísticas (`/estadisticas`):** TOE también puede consultar indicadores agregados por año, bimestre, mes y sección para sus informes de convivencia.

---

## 4. Dirección y Comité de Gestión del Bienestar

- **Casos graves y muy graves:** ambos envían aviso inmediato por correo tanto a **Dirección** como a **TOE** (plazo de 24 h). TOE instruye los casos graves, pero el Director también puede intervenir directamente en ellos. Las faltas muy graves y las dudas de gravedad pasan al **Comité de Gestión del Bienestar**.
- **Medidas sancionadoras (`8.3.2`):** solo el **Director** (o el Comité en suplencia si el Director tuviese conflicto de interés) puede registrar *Suspensión temporal (1 a 3 días hábiles)*, *Matrícula condicional* o *Separación definitiva*. El formulario calcula la fecha de término en días hábiles, permite marcar con un toque los criterios de proporcionalidad (`7.4`) y verifica que conste el descargo previo (o el motivo en una línea si no asistió).
- **Reconsideración (`9.2`):** ante una separación definitiva, la familia cuenta con 3 días hábiles para solicitar reconsideración y Dirección con el Comité disponen de 5 días hábiles para resolverla.

---

## 5. Administración (subdirección)

- **Calendario de bimestres (`/administracion/bimestres`):** al inicio de cada año escolar, registrar las fechas oficiales de inicio y término de los 4 bimestres.
- **Importar Excel (`/administracion/importar`):** carga de matrícula anual y nómina de personal con vista previa antes de confirmar.
- **Tipos de incidencia (`/administracion/tipos`):** administración del catálogo DS 021-2026, ámbito (*Disciplina* / *Protección*) y umbrales de alerta (en días, bimestre o año).
- **Revisión semestral de accesos (`/administracion`):** verificar cada 6 meses la lista de usuarios activos y dejar constancia con un clic.
- **Conservación y anonimización (`/administracion/conservacion`):** anonimizar a egresados que cumplieron 5 años desde su última matrícula (limpia datos personales, adjuntos y detalles estructurados de actuaciones). **No se puede deshacer.**

---

## 6. Solución rápida de problemas y mantenimiento

| Situación | Qué hacer |
|---|---|
| «Ese correo no tiene acceso» | Subdirección verifica o agrega el correo Google en *Administración → Padrón de personas*. |
| Falló el envío del correo de aviso | Avisar directamente y usar el botón *Reenviar aviso* en el caso. Si persiste, verificar `CORREO_RELE` y `CORREO_CLAVE` en Render. |
| Registro duplicado o equivocado | Entrar a la incidencia y usar *Anular registro por error* indicando el motivo. |
| No permite anonimizar a una persona | Sigue activa en el colegio o tiene una incidencia grave/atención abierta: cerrar el caso primero. |

| Frecuencia | Tarea | Dónde |
|---|---|---|
| Marzo | Configurar los 4 bimestres, importar matrícula/nómina y actualizar integrantes del Comité | *Administración* |
| Cada domingo | Respaldo automático cifrado; verificar ejecución periódicamente | GitHub → *Actions* |
| Cada 6 meses | Revisar accesos activos, probar restauración de respaldo y revisar uso de Neon/Render | *Administración* y paneles |
| Diciembre | Anonimizar registros que cumplieron 5 años de conservación | *Administración → Conservación* |
