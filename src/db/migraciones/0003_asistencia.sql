CREATE TYPE "public"."estado_asistencia" AS ENUM('presente', 'ausente', 'tardanza');--> statement-breakpoint
CREATE TABLE "asistencia" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "asistencia_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"matricula_id" integer NOT NULL,
	"fecha" date NOT NULL,
	"estado" "estado_asistencia" NOT NULL,
	"justificada" boolean DEFAULT false NOT NULL,
	"hora_llegada" time,
	"motivo" text,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"creado_por" text NOT NULL,
	CONSTRAINT "solo_se_justifica_una_falta" CHECK (not "asistencia"."justificada" or "asistencia"."estado" <> 'presente')
);
--> statement-breakpoint
ALTER TABLE "asistencia" ADD CONSTRAINT "asistencia_matricula_id_matricula_id_fk" FOREIGN KEY ("matricula_id") REFERENCES "public"."matricula"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asistencia" ADD CONSTRAINT "asistencia_creado_por_usuario_id_fk" FOREIGN KEY ("creado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "asistencia_por_dia" ON "asistencia" USING btree ("matricula_id","fecha");--> statement-breakpoint
CREATE INDEX "asistencia_fecha_index" ON "asistencia" USING btree ("fecha");