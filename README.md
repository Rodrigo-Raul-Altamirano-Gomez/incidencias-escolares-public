# Incidencias escolares

Aplicación web para registrar incidencias, atenciones y asistencia. Documentación en [docs](docs/01-vision.md). Guía para el personal: [docs/05-guia.md](docs/05-guia.md).

## Trabajar en tu equipo

Necesitas Node 22 o superior y PostgreSQL.

1. `npm install`
2. `npm run bd:iniciar` crea la base de datos local. Después, `npm run dev` la enciende solo.
3. Completar `.env.local`.
4. `npm run bd:migrar`
5. `npm run crear-admin -- tu.correo@gmail.com "APELLIDOS Nombres"`
6. `npm run dev` y abrir http://localhost:3000. En Windows basta con doble clic en `Iniciar.cmd`.

| Comando | Para qué |
|---|---|
| `npm run comprobar` | Estilo, tipos y pruebas. Ejecutar antes de publicar |
| `npm run bd:generar` | Crear la migración tras cambiar `src/db/esquema.ts` |
| `npm run bd:migrar` | Aplicar las migraciones |

## Puesta en marcha

Todo se crea con la cuenta de Google del colegio, con verificación en dos pasos.

**1. Base de datos.** En [Neon](https://neon.com), crear un proyecto con PostgreSQL 18 en la región *AWS US East (N. Virginia)*. Guardar dos direcciones de conexión: la *pooled* (para la aplicación) y la directa (para migrar y copiar).

**2. Ingreso con Google.** En [Google Cloud](https://console.cloud.google.com), crear un proyecto y en *APIs y servicios*:
- Pantalla de consentimiento: tipo *Externo*, publicada en producción.
- Credenciales → ID de cliente OAuth → *Aplicación web*. URI de redirección: `https://DIRECCIÓN/api/auth/callback/google`, y `http://localhost:3000/api/auth/callback/google` para desarrollo.

**3. Aplicación.** En [Render](https://render.com), crear un *Web Service* gratuito desde este repositorio, con el `Dockerfile` y la región *Virginia*. Variables: las de `.env.example`, con `BETTER_AUTH_URL` igual a la dirección que asigne Render. Cada cambio en `main` se publica solo. El plan gratuito bloquea el correo directo (SMTP): los avisos salen por el paso 6.

**4. Tablas y primer administrador.** Desde tu equipo, en PowerShell, con la dirección directa de Neon:

```powershell
$env:DATABASE_URL = "DIRECCIÓN_DIRECTA"; npm run bd:migrar; npm run crear-admin -- correo@gmail.com "APELLIDOS Nombres"; Remove-Item Env:DATABASE_URL
```

**5. Copias.** En GitHub, *Settings → Secrets and variables → Actions*, crear el secreto `DATABASE_URL` con la dirección directa de Neon. Las copias quedan en la pestaña *Actions* y se borran a las 6 semanas. El repositorio debe ser privado.

Lanzar *Copia semanal* a mano una vez para comprobarla.

**6. Avisos por correo.** Los envía la cuenta de Google del colegio con un pequeño Apps Script, por HTTPS, que Render no bloquea. El correo lleva solo el código, la gravedad y el enlace.

1. Con la cuenta del colegio, en [script.google.com](https://script.google.com), crear un proyecto *Avisos incidencias* y pegar:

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

2. *Configuración del proyecto → Propiedades de la secuencia de comandos*: agregar `CLAVE` con una clave larga inventada.
3. *Implementar → Nueva implementación → Aplicación web*, ejecutar como *Yo*, acceso *Cualquier usuario*. Autorizar y copiar la dirección que termina en `/exec`.
4. En Render, `CORREO_RELE` con esa dirección y `CORREO_CLAVE` con la misma clave.
5. Registrar una incidencia grave de prueba, comprobar que llega el aviso y anularla.

Una cuenta gratuita de Google envía hasta 100 avisos al día; una de Google Workspace, 1500.

## Restaurar una copia

Probarlo cada 6 meses. Descargar la última copia desde *Actions* y:

```powershell
createdb -U postgres prueba_copia
pg_restore -U postgres --no-owner -d prueba_copia copia.dump
```

Comparar la cantidad de registros con la aplicación. Para recuperar producción, se hace igual sobre una base nueva de Neon y se cambia `DATABASE_URL` en Render.
