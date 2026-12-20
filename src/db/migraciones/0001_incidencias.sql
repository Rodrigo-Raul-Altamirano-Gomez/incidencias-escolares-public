CREATE TYPE "public"."clase_anotacion" AS ENUM('antecedente', 'seguimiento', 'reconocimiento');--> statement-breakpoint
CREATE TYPE "public"."cuenta_alerta" AS ENUM('incidencias', 'tardanzas', 'faltas');--> statement-breakpoint
CREATE TYPE "public"."estado_actuacion" AS ENUM('pendiente', 'realizada', 'no_realizada');--> statement-breakpoint
CREATE TYPE "public"."estado_atencion" AS ENUM('abierta', 'cerrada');--> statement-breakpoint
CREATE TYPE "public"."estado_incidencia" AS ENUM('registrada', 'en_atencion', 'cerrada', 'anulada');--> statement-breakpoint
CREATE TYPE "public"."gravedad" AS ENUM('leve', 'grave', 'muy_grave');--> statement-breakpoint
CREATE TYPE "public"."instancia" AS ENUM('toe', 'comite');--> statement-breakpoint
CREATE TYPE "public"."papel" AS ENUM('afectado', 'presunto_responsable', 'testigo', 'otro', 'por_confirmar');--> statement-breakpoint
CREATE TABLE "actuacion" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "actuacion_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"incidencia_id" integer,
	"atencion_id" integer,
	"tipo" text NOT NULL,
	"estado" "estado_actuacion" NOT NULL,
	"fecha" date NOT NULL,
	"hora" time,
	"medio" text,
	"responsable" text,
	"asistentes" text,
	"descripcion" text NOT NULL,
	"resultado" text,
	"entidad" text,
	"documento" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" text NOT NULL,
	CONSTRAINT "actuacion_de_un_caso" CHECK (num_nonnulls("actuacion"."incidencia_id", "actuacion"."atencion_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "adjunto" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "adjunto_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"incidencia_id" integer,
	"atencion_id" integer,
	"nombre" text NOT NULL,
	"formato" text NOT NULL,
	"tamano" integer NOT NULL,
	"contenido" "bytea" NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" text NOT NULL,
	CONSTRAINT "adjunto_de_un_caso" CHECK (num_nonnulls("adjunto"."incidencia_id", "adjunto"."atencion_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "anotacion" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "anotacion_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"persona_id" integer NOT NULL,
	"clase" "clase_anotacion" NOT NULL,
	"texto" text NOT NULL,
	"fecha" date NOT NULL,
	"fuente" text,
	"anulada" boolean DEFAULT false NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "atencion" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "atencion_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"a_cargo" "instancia" NOT NULL,
	"gravedad" "gravedad" NOT NULL,
	"estado" "estado_atencion" DEFAULT 'abierta' NOT NULL,
	"motivo_cierre" text,
	"resultado" text,
	"cerrada_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "atencion_incidencia" (
	"atencion_id" integer NOT NULL,
	"incidencia_id" integer NOT NULL,
	"es_referencia" boolean DEFAULT false NOT NULL,
	CONSTRAINT "atencion_incidencia_atencion_id_incidencia_id_pk" PRIMARY KEY("atencion_id","incidencia_id")
);
--> statement-breakpoint
CREATE TABLE "incidencia" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "incidencia_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"tipo_id" integer NOT NULL,
	"gravedad" "gravedad" NOT NULL,
	"urgente" boolean DEFAULT false NOT NULL,
	"relato" text NOT NULL,
	"fecha" date,
	"hora" time,
	"fecha_aproximada" text,
	"lugar" text,
	"estado" "estado_incidencia" DEFAULT 'registrada' NOT NULL,
	"correo_enviado" boolean,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "matricula" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "matricula_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"persona_id" integer NOT NULL,
	"anio" integer NOT NULL,
	"grado" integer NOT NULL,
	"seccion" text NOT NULL,
	"activa" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grado_valido" CHECK ("matricula"."grado" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "participante" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "participante_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"incidencia_id" integer NOT NULL,
	"persona_id" integer,
	"papel" "papel" NOT NULL,
	"detalle" text,
	"grado" integer,
	"seccion" text,
	CONSTRAINT "participante_identificado" CHECK (num_nonnulls("participante"."persona_id", "participante"."detalle") > 0)
);
--> statement-breakpoint
CREATE TABLE "tipo_incidencia" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "tipo_incidencia_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"nombre" text NOT NULL,
	"gravedad" "gravedad" NOT NULL,
	"urgente" boolean DEFAULT false NOT NULL,
	"cuenta" "cuenta_alerta" DEFAULT 'incidencias' NOT NULL,
	"veces" integer,
	"dias" integer,
	"activo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "tipo_incidencia_nombre_unique" UNIQUE("nombre")
);
--> statement-breakpoint
ALTER TABLE "actuacion" ADD CONSTRAINT "actuacion_incidencia_id_incidencia_id_fk" FOREIGN KEY ("incidencia_id") REFERENCES "public"."incidencia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "actuacion" ADD CONSTRAINT "actuacion_atencion_id_atencion_id_fk" FOREIGN KEY ("atencion_id") REFERENCES "public"."atencion"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "actuacion" ADD CONSTRAINT "actuacion_creado_por_usuario_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adjunto" ADD CONSTRAINT "adjunto_incidencia_id_incidencia_id_fk" FOREIGN KEY ("incidencia_id") REFERENCES "public"."incidencia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adjunto" ADD CONSTRAINT "adjunto_atencion_id_atencion_id_fk" FOREIGN KEY ("atencion_id") REFERENCES "public"."atencion"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adjunto" ADD CONSTRAINT "adjunto_creado_por_usuario_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anotacion" ADD CONSTRAINT "anotacion_persona_id_persona_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."persona"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anotacion" ADD CONSTRAINT "anotacion_creado_por_usuario_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "atencion" ADD CONSTRAINT "atencion_creado_por_usuario_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "atencion_incidencia" ADD CONSTRAINT "atencion_incidencia_atencion_id_atencion_id_fk" FOREIGN KEY ("atencion_id") REFERENCES "public"."atencion"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "atencion_incidencia" ADD CONSTRAINT "atencion_incidencia_incidencia_id_incidencia_id_fk" FOREIGN KEY ("incidencia_id") REFERENCES "public"."incidencia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incidencia" ADD CONSTRAINT "incidencia_tipo_id_tipo_incidencia_id_fk" FOREIGN KEY ("tipo_id") REFERENCES "public"."tipo_incidencia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incidencia" ADD CONSTRAINT "incidencia_creado_por_usuario_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matricula" ADD CONSTRAINT "matricula_persona_id_persona_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."persona"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participante" ADD CONSTRAINT "participante_incidencia_id_incidencia_id_fk" FOREIGN KEY ("incidencia_id") REFERENCES "public"."incidencia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "participante" ADD CONSTRAINT "participante_persona_id_persona_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."persona"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "actuacion_incidencia_id_index" ON "actuacion" USING btree ("incidencia_id");--> statement-breakpoint
CREATE INDEX "actuacion_atencion_id_index" ON "actuacion" USING btree ("atencion_id");--> statement-breakpoint
CREATE INDEX "adjunto_incidencia_id_index" ON "adjunto" USING btree ("incidencia_id");--> statement-breakpoint
CREATE INDEX "adjunto_atencion_id_index" ON "adjunto" USING btree ("atencion_id");--> statement-breakpoint
CREATE INDEX "anotacion_persona_id_index" ON "anotacion" USING btree ("persona_id");--> statement-breakpoint
CREATE UNIQUE INDEX "incidencia_en_una_atencion" ON "atencion_incidencia" USING btree ("incidencia_id") WHERE not "atencion_incidencia"."es_referencia";--> statement-breakpoint
CREATE INDEX "incidencia_estado_index" ON "incidencia" USING btree ("estado");--> statement-breakpoint
CREATE INDEX "incidencia_creado_por_index" ON "incidencia" USING btree ("creado_por");--> statement-breakpoint
CREATE UNIQUE INDEX "matricula_activa" ON "matricula" USING btree ("persona_id","anio") WHERE "matricula"."activa";--> statement-breakpoint
CREATE INDEX "matricula_anio_grado_seccion_index" ON "matricula" USING btree ("anio","grado","seccion");--> statement-breakpoint
CREATE INDEX "participante_incidencia_id_index" ON "participante" USING btree ("incidencia_id");--> statement-breakpoint
CREATE INDEX "participante_persona_id_index" ON "participante" USING btree ("persona_id");