# Sistema de Convivencia e Incidencias Escolares

Aplicación web para la gestión integral de la convivencia escolar, incidencias disciplinarias, protección del estudiante y control diario de asistencia en instituciones educativas de nivel secundario (Perú), alineada con los lineamientos del **DS N.° 021-2026-MINEDU**.

Está diseñada para reemplazar registros dispersos en papel o cuadernos de ocurrencias por un flujo ágil, móvil y sin burocracia innecesaria, cuidando la privacidad de los datos personales de menores.

---

## Funcionalidades principales

- **Registro ágil de incidencias (multi-tipo):** catálogo configurable separado en *Disciplina* (leves, graves, muy graves) y *Protección y bienestar* (no cuentan como faltas del afectado). Permite marcar varios tipos a la vez, señalar duda de gravedad para dirimencia del Comité, seleccionar participantes filtrando por **grado y sección** (lista completa del salón) y registrar **medida inmediata + cierre en un solo paso** para faltas leves.
- **Expedientes de atención y línea de tiempo:** agrupación de incidencias relacionadas, indicadores de plazos (`24 h`, `3 días` de dirimencia, `5 días` de reconsideración), actuaciones estructuradas filtradas según rol, **sugerencia orientativa de medidas** según gravedad e historial, y control de debido proceso en medidas sancionadoras.
- **Asistencia diaria y tardanzas en puerta:** pase de lista por sección (asume presentes y marca excepciones), registro rápido en la entrada con contador de tardanzas del **bimestre vigente**, aviso preventivo a la 3.ª tardanza y alerta normativa desde la 4.ª, más matriz mensual para SIAGIE.
- **Alertas normativas y resumen de conducta:** detección automática de reincidencias por bimestre y año escolar, y tabla bimestral de conducta por estudiante (tardanzas, faltas, medidas correctivas, sanciones y reconocimientos).
- **Impresión formal A4 con resguardo selectivo:** generación de actas con 4 recuadros de firma y selector para entregar copia a apoderados ocultando automáticamente la identidad de otros estudiantes involucrados.
- **Estadísticas agregadas y auditoría:** cifras y gráficos por año, bimestre, mes, ámbito, gravedad, medidas aplicadas y aula (sin datos nominales), bitácora completa de accesos y modificaciones, importación desde Excel (`.xlsx`), calendario de bimestres y anonimización de egresados tras 5 años.

## Roles y control de acceso

- **Docente / Tutor:** registra incidencias, gestiona y cierra sus propias faltas leves e imprime copias.
- **Auxiliar de educación:** pasa asistencia diaria, registra tardanzas en puerta y consulta matrices mensuales.
- **TOE:** atiende casos graves y urgentes, abre expedientes, gestiona alertas, perfiles, anotaciones y estadísticas.
- **Directivo:** consulta estadísticas agregadas.
- **Director:** interviene en casos graves y muy graves, dicta medidas sancionadoras, consulta estadísticas, perfiles, asistencia y bitácora.
- **Comité de Gestión del Bienestar:** atiende casos muy graves, dirimencias de gravedad y suplencias por conflicto de interés.
- **Administración:** importa matrícula y nómina desde Excel, configura bimestres y tipos de incidencia, otorga accesos y ejecuta anonimizaciones (sin acceso a relatos de incidencias).

En todo el sistema rige **conflicto de interés**: quien participa en un caso (salvo como testigo) no puede verlo, gestionarlo ni recibir sus avisos.

## Stack tecnológico

- **Frontend y Backend:** Next.js 16 (App Router, Server Actions), React 19, TypeScript, Tailwind CSS 4
- **Base de datos:** PostgreSQL 18 + Drizzle ORM (Neon en producción; PGlite en pruebas)
- **Autenticación y validación:** Better Auth (Google OAuth) + Zod 4
- **Pruebas:** Vitest + PGlite (`190` pruebas automatizadas de permisos, negocio, asistencia, anonimización, conducta e impresión)

## Documentación

- [Visión del producto](docs/01-vision.md)
- [Especificación de requisitos (ERS)](docs/02-ers.md)
- [Diseño técnico](docs/03-diseno-tecnico.md)
- [Plan de implementación](docs/04-plan-implementacion.md)
- [Guía de uso para el personal](docs/05-guia.md)

---

## Trabajar en tu equipo

Necesitas Node 22 o superior y PostgreSQL 18.

1. `npm install`
2. `npm run bd:iniciar` crea e inicia la base de datos local (puerto `5433`). Después, `npm run dev` la enciende solo.
3. Copiar `.env.example` a `.env.local` y completar las variables.
4. `npm run bd:migrar`
5. `npm run crear-admin -- tu.correo@gmail.com "APELLIDOS Nombres"`
6. `npm run dev` y abrir `http://localhost:3000`. En Windows basta con doble clic en `Iniciar.cmd`.

| Comando | Para qué |
|---|---|
| `npm run comprobar` | Estilo (ESLint), tipos (TypeScript) y pruebas (Vitest) |
| `npm run bd:generar` | Generar migración tras cambiar `src/db/esquema.ts` |
| `npm run bd:migrar` | Aplicar migraciones pendientes |

## Puesta en marcha en la nube

**1. Base de datos.** En [Neon](https://neon.com), crear un proyecto PostgreSQL 18 y guardar la URL *pooled* (para la aplicación) y la directa (para migrar).

**2. Ingreso con Google.** En [Google Cloud](https://console.cloud.google.com), configurar la pantalla de consentimiento y crear credenciales OAuth de tipo *Aplicación web* con URI de redirección `https://TU_DOMINIO/api/auth/callback/google` (y `http://localhost:3000/api/auth/callback/google` en local).

**3. Aplicación.** Desplegar con el `Dockerfile` (por ejemplo en [Render](https://render.com)), configurando las variables de `.env.example` con `BETTER_AUTH_URL` apuntando a tu dominio.

**4. Tablas y primer administrador.** En PowerShell, usando la URL directa de PostgreSQL:

```powershell
$env:DATABASE_URL = "DIRECCION_DIRECTA"; npm run bd:migrar; npm run crear-admin -- correo@gmail.com "APELLIDOS Nombres"; Remove-Item Env:DATABASE_URL
```

**5. Avisos por correo (opcional).** Si el alojamiento bloquea SMTP saliente, los avisos de casos graves/urgentes pueden enviarse mediante un relé HTTPS en Google Apps Script (`CORREO_RELE` y `CORREO_CLAVE`):

```js
function doPost(e) {
  const aviso = JSON.parse(e.postData.contents);
  const clave = PropertiesService.getScriptProperties().getProperty("CLAVE");
  if (!clave || aviso.clave !== clave) return ContentService.createTextOutput("no");
  aviso.para.forEach((correo) =>
    MailApp.sendEmail(correo, aviso.asunto, aviso.cuerpo, { name: "Incidencias escolares" }),
  );
  return ContentService.createTextOutput("ok");
}
```
