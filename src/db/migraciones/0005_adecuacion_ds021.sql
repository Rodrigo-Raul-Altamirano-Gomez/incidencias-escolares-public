CREATE TYPE "public"."ambito_tipo" AS ENUM('disciplina', 'proteccion');--> statement-breakpoint
CREATE TYPE "public"."ventana_alerta" AS ENUM('dias', 'bimestre', 'anio');--> statement-breakpoint
ALTER TYPE "public"."clase_anotacion" ADD VALUE 'apoyo_acreditado';--> statement-breakpoint
CREATE TABLE "bimestre" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "bimestre_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"anio" integer NOT NULL,
	"numero" integer NOT NULL,
	"inicio" date NOT NULL,
	"fin" date NOT NULL,
	CONSTRAINT "bimestre_valido" CHECK ("bimestre"."numero" between 1 and 4 and "bimestre"."inicio" <= "bimestre"."fin")
);
--> statement-breakpoint
CREATE TABLE "incidencia_tipo" (
	"incidencia_id" integer NOT NULL,
	"tipo_id" integer NOT NULL,
	CONSTRAINT "incidencia_tipo_incidencia_id_tipo_id_pk" PRIMARY KEY("incidencia_id","tipo_id")
);
--> statement-breakpoint
ALTER TABLE "actuacion" ADD COLUMN "persona_id" integer;--> statement-breakpoint
ALTER TABLE "actuacion" ADD COLUMN "comunicado_familia" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "actuacion" ADD COLUMN "datos" jsonb;--> statement-breakpoint
ALTER TABLE "incidencia" ADD COLUMN "duda_gravedad" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tipo_incidencia" ADD COLUMN "ambito" "ambito_tipo" DEFAULT 'disciplina' NOT NULL;--> statement-breakpoint
ALTER TABLE "tipo_incidencia" ADD COLUMN "codigo_norma" text;--> statement-breakpoint
ALTER TABLE "tipo_incidencia" ADD COLUMN "ventana" "ventana_alerta" DEFAULT 'dias' NOT NULL;--> statement-breakpoint
ALTER TABLE "incidencia_tipo" ADD CONSTRAINT "incidencia_tipo_incidencia_id_incidencia_id_fk" FOREIGN KEY ("incidencia_id") REFERENCES "public"."incidencia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incidencia_tipo" ADD CONSTRAINT "incidencia_tipo_tipo_id_tipo_incidencia_id_fk" FOREIGN KEY ("tipo_id") REFERENCES "public"."tipo_incidencia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bimestre_por_anio" ON "bimestre" USING btree ("anio","numero");--> statement-breakpoint
CREATE INDEX "incidencia_tipo_tipo_id_index" ON "incidencia_tipo" USING btree ("tipo_id");--> statement-breakpoint
ALTER TABLE "actuacion" ADD CONSTRAINT "actuacion_persona_id_persona_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."persona"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "actuacion_persona_id_index" ON "actuacion" USING btree ("persona_id");--> statement-breakpoint
-- Cada incidencia conserva su tipo: pasa de incidencia.tipo_id a la tabla incidencia_tipo.
INSERT INTO "incidencia_tipo" ("incidencia_id", "tipo_id") SELECT "id", "tipo_id" FROM "incidencia";--> statement-breakpoint
ALTER TABLE "incidencia" DROP CONSTRAINT "incidencia_tipo_id_tipo_incidencia_id_fk";
--> statement-breakpoint
ALTER TABLE "incidencia" DROP COLUMN "tipo_id";--> statement-breakpoint
-- Normaliza tipos de actuación previos al catálogo estructurado del DS 021-2026-MINEDU.
UPDATE "actuacion" SET "tipo" = CASE "tipo"
  WHEN 'Medida inmediata' THEN 'intervencion_inmediata'
  WHEN 'Conversación' THEN 'intervencion_inmediata'
  WHEN 'Llamada' THEN 'comunicacion_familia'
  WHEN 'Aviso o citación al apoderado' THEN 'comunicacion_familia'
  WHEN 'Reunión' THEN 'reunion_compromiso'
  WHEN 'Compromiso' THEN 'reunion_compromiso'
  WHEN 'Acuerdo del comité' THEN 'pronunciamiento_comite'
  WHEN 'Derivación' THEN 'derivacion'
  WHEN 'Otra' THEN 'intervencion_inmediata'
  ELSE "tipo"
END;--> statement-breakpoint
UPDATE "actuacion" SET "comunicado_familia" = true WHERE "tipo" = 'comunicacion_familia';--> statement-breakpoint
-- Catálogo del DS 021-2026-MINEDU. Los tipos de la versión 2.0 se adecuan sin perder su historial;
-- los que la norma no contempla quedan desactivados y se pueden reactivar desde Administración.
UPDATE "tipo_incidencia" SET "nombre" = 'Incumplimiento de tareas o deberes académicos', "codigo_norma" = '7.1.a', "veces" = NULL, "dias" = NULL WHERE "nombre" = 'Incumplimiento de tareas';--> statement-breakpoint
UPDATE "tipo_incidencia" SET "nombre" = 'Higiene, uniforme, presentación personal o accesorios prohibidos', "codigo_norma" = '6.7', "veces" = NULL, "dias" = NULL WHERE "nombre" = 'Uniforme o presentación personal';--> statement-breakpoint
UPDATE "tipo_incidencia" SET "nombre" = 'Otra falta leve prevista en el Reglamento Interno', "codigo_norma" = '7.2' WHERE "nombre" = 'Otro';--> statement-breakpoint
UPDATE "tipo_incidencia" SET "nombre" = 'Tardanza reiterada injustificada (más de 3 en el bimestre con aviso previo)', "gravedad" = 'grave', "codigo_norma" = '7.3.1.d', "veces" = 4, "dias" = NULL, "ventana" = 'bimestre' WHERE "nombre" = 'Tardanzas reiteradas';--> statement-breakpoint
UPDATE "tipo_incidencia" SET "nombre" = 'Inasistencias reiteradas sin justificar', "ambito" = 'proteccion' WHERE "nombre" = 'Inasistencias reiteradas';--> statement-breakpoint
UPDATE "tipo_incidencia" SET "nombre" = 'Acoso escolar reiterado o concertado (bullying o ciberbullying)', "gravedad" = 'muy_grave', "urgente" = true, "codigo_norma" = '7.3.2.d', "veces" = NULL, "dias" = NULL WHERE "nombre" = 'Hostigamiento o bullying';--> statement-breakpoint
UPDATE "tipo_incidencia" SET "nombre" = 'Agresión física leve sin lesión o agresión psicológica', "codigo_norma" = '7.3.1.e', "veces" = 2, "dias" = NULL, "ventana" = 'anio' WHERE "nombre" = 'Agresión entre estudiantes';--> statement-breakpoint
UPDATE "tipo_incidencia" SET "nombre" = 'Posesión o consumo de sustancias prohibidas (sin comercialización)', "urgente" = true, "codigo_norma" = '7.3.1.f', "veces" = NULL, "dias" = NULL WHERE "nombre" = 'Consumo de alcohol u otras sustancias';--> statement-breakpoint
UPDATE "tipo_incidencia" SET "nombre" = 'Situación de riesgo socioemocional o de salud', "ambito" = 'proteccion' WHERE "nombre" = 'Situación de riesgo';--> statement-breakpoint
UPDATE "tipo_incidencia" SET "nombre" = 'Violencia de trabajador hacia estudiante', "ambito" = 'proteccion' WHERE "nombre" = 'Violencia de trabajador a estudiante';--> statement-breakpoint
UPDATE "tipo_incidencia" SET "nombre" = 'Violencia familiar o en el hogar hacia estudiante', "ambito" = 'proteccion' WHERE "nombre" = 'Violencia familiar';--> statement-breakpoint
UPDATE "tipo_incidencia" SET "nombre" = 'Actos de connotación sexual, acoso o violencia sexual', "codigo_norma" = '7.3.2.c' WHERE "nombre" = 'Violencia sexual';--> statement-breakpoint
UPDATE "tipo_incidencia" SET "activo" = false, "veces" = NULL, "dias" = NULL WHERE "nombre" IN ('Conflicto entre estudiantes', 'Violencia de estudiante a trabajador');--> statement-breakpoint
INSERT INTO "tipo_incidencia" ("nombre", "gravedad", "urgente", "codigo_norma", "veces", "ventana") VALUES
  ('Interrupción de clase o incumplimiento de normas del aula', 'leve', false, '7.1.a', NULL, 'dias'),
  ('Daño a la propiedad o mobiliario escolar (sin vandalismo grave)', 'grave', false, '7.3.1.a', 2, 'anio'),
  ('Reincidencia en faltas leves (3 o más en el año con aviso previo)', 'grave', false, '7.3.1.b', NULL, 'dias'),
  ('Uso indebido de teléfono móvil o dispositivo electrónico sin autorización', 'grave', false, '7.3.1.c', 2, 'bimestre'),
  ('Presentación de justificativos simples adulterados', 'grave', false, '7.3.1.g', NULL, 'dias'),
  ('Conductas contra la intimidad, dignidad o integridad (amenazas, humillación, divulgación)', 'grave', false, '7.3.1.h', 2, 'anio'),
  ('Incitación a conductas peligrosas, retos virales o apuestas', 'grave', true, '7.3.1.i', NULL, 'dias'),
  ('Atentar contra la imagen institucional de la comunidad educativa', 'grave', false, '7.3.1.j', NULL, 'dias'),
  ('Actos de odio o apología a la violencia', 'muy_grave', false, '7.3.2.a', NULL, 'dias'),
  ('Actos de discriminación', 'muy_grave', false, '7.3.2.b', NULL, 'dias'),
  ('Alteración violenta del orden o toma de instalaciones', 'muy_grave', true, '7.3.2.e', NULL, 'dias'),
  ('Daño intencional grave, sabotaje o destrucción de infraestructura', 'muy_grave', false, '7.3.2.f', NULL, 'dias'),
  ('Extorsión, coacción, cobro de cupos o bautizos escolares', 'muy_grave', true, '7.3.2.g', NULL, 'dias'),
  ('Falsa denuncia, difamación u obstrucción de la labor docente', 'muy_grave', false, '7.3.2.h', NULL, 'dias'),
  ('Falsificación o alteración de documentos oficiales o públicos', 'muy_grave', false, '7.3.2.i', NULL, 'dias'),
  ('Difusión no autorizada de datos personales sensibles', 'muy_grave', false, '7.3.2.j', NULL, 'dias'),
  ('Fraude en evaluaciones por medios físicos o tecnológicos', 'muy_grave', false, '7.3.2.k', NULL, 'dias'),
  ('Organización o captación para actividades delictivas, pandillaje o apuestas', 'muy_grave', true, '7.3.2.l', NULL, 'dias'),
  ('Promoción, facilitación o comercialización de sustancias prohibidas', 'muy_grave', true, '7.3.2.m', NULL, 'dias'),
  ('Portar, exhibir o usar armas, réplicas u objetos punzocortantes', 'muy_grave', true, '7.3.2.n', NULL, 'dias'),
  ('Suplantación de identidad en redes o plataformas virtuales', 'muy_grave', false, '7.3.2.o', NULL, 'dias'),
  ('Tenencia, fabricación o uso de artefactos incendiarios o explosivos', 'muy_grave', true, '7.3.2.p', NULL, 'dias'),
  ('Grabación o difusión de imágenes o audios que vulneren la intimidad', 'muy_grave', true, '7.3.2.q', NULL, 'dias'),
  ('Hurto o robo de bienes patrimoniales', 'muy_grave', false, '7.3.2.r', NULL, 'dias');
