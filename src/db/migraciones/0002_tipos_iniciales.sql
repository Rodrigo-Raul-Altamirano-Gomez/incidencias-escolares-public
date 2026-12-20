-- Tipos de incidencia iniciales (ERS, anexo). Después se administran desde la aplicación.
INSERT INTO "tipo_incidencia" ("nombre", "gravedad", "urgente", "cuenta", "veces", "dias") VALUES
  ('Incumplimiento de tareas', 'leve', false, 'incidencias', 3, 30),
  ('Uniforme o presentación personal', 'leve', false, 'incidencias', 3, 30),
  ('Conflicto entre estudiantes', 'leve', false, 'incidencias', 3, 30),
  ('Tardanzas reiteradas', 'leve', false, 'tardanzas', 5, 30),
  ('Inasistencias reiteradas', 'leve', false, 'faltas', 3, 30),
  ('Hostigamiento o bullying', 'grave', false, 'incidencias', 2, 60),
  ('Agresión entre estudiantes', 'grave', false, 'incidencias', 2, 60),
  ('Violencia de estudiante a trabajador', 'grave', false, 'incidencias', 2, 60),
  ('Consumo de alcohol u otras sustancias', 'grave', false, 'incidencias', 2, 60),
  ('Situación de riesgo', 'grave', true, 'incidencias', NULL, NULL),
  ('Violencia de trabajador a estudiante', 'muy_grave', true, 'incidencias', NULL, NULL),
  ('Violencia familiar', 'muy_grave', true, 'incidencias', NULL, NULL),
  ('Violencia sexual', 'muy_grave', true, 'incidencias', NULL, NULL),
  ('Otro', 'leve', false, 'incidencias', NULL, NULL);
