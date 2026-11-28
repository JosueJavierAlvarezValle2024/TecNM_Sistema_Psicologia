# Preparar la base para una demo

`preparar-demo.sh` deja la **Agenda** lista para ensayar o presentar la demo: crea citas **relativas a hoy** para `psicologo` y `psicologo2`, con alumnos del CSV demo de tamizajes y de la plantilla. Se puede correr las veces que quieras; cada vez reemplaza las citas demo de la corrida anterior.

## Cómo correrlo

Con los contenedores arriba, en **Git Bash** desde la raíz del repo:

```bash
bash scripts/demo/preparar-demo.sh
```

1. Hace un respaldo con `pg_dump` en `C:\Users\<tu usuario>\tecnm-backups\` (fuera del repo). Si el respaldo falla, no toca la base.
2. Aplica `preparar-demo.sql` en **una sola transacción**: si algo falla, no se guarda nada.
3. Muestra las citas demo que quedaron.

**Córrelo el mismo día de la demo y en horario de trabajo:** las citas de "hoy" se calculan desde la hora actual (unas horas antes y después). Si lo corres muy tarde, pueden caer de noche o al día siguiente.

## Qué hace y qué no

- Solo maneja las citas con la marca `created_by = 'script-demo@tecnm.example'`. **No** modifica alumnos, tamizajes, importaciones ni aplicaciones, ni las citas que creaste desde la aplicación.
- Días hábiles: "el día hábil anterior" y "el siguiente" saltan sábado y domingo.
- Si una cita demo ya tiene una aplicación ligada (aplicaste un instrumento desde ella en un ensayo), **no se borra** y el script avisa.
- Si una cita del plan chocaría con otra cita programada (del mismo psicólogo o del mismo alumno, como valida la Agenda), **no se crea** y el script avisa.
- Al final comprueba que no haya choques entre citas programadas; si los hubiera, deshace todo.

## Citas que crea

| Psicólogo | Cuándo | Estado | Alumno | Motivo |
| --- | --- | --- | --- | --- |
| psicologo | 2 días hábiles antes, 10:00 | Completada | M20260001 Ana Sofía López | Evaluación inicial |
| psicologo | Día hábil anterior, 09:00 | Cancelada | D2600002 Mateo Garza | Entrevista inicial |
| psicologo | Día hábil anterior, 12:00 | No asistió | M20240006 Alex Moreno | Seguimiento académico |
| psicologo | Hoy, 2 h antes de la hora actual | Programada | D2600005 Regina Elizondo | Valoración por alerta crítica en el tamizaje |
| psicologo | Hoy, 1 h después de la hora actual | Programada | D2600004 Santiago Villarreal | Valoración profesional |
| psicologo | Siguiente día hábil, 10:00 | Programada | D2600007 Ximena Siller | Valoración profesional |
| psicologo | En 2 días hábiles, 11:00 | Programada | D2600003 Camila Treviño | Seguimiento |
| psicologo | En 3 días hábiles, 09:00 | Programada | M20260001 Ana Sofía López | Seguimiento |
| psicologo2 | Día hábil anterior, 11:00 | Completada | D2600010 Leonardo Hernández | Psicoeducación y fortalecimiento |
| psicologo2 | Hoy, 1 h antes de la hora actual | Programada | D2600009 Sofía Martínez | Valoración por riesgo inmediato en el tamizaje |
| psicologo2 | Hoy, 2 h después de la hora actual | Programada | D2600006 Emiliano Zertuche | Primera entrevista |
| psicologo2 | Siguiente día hábil, 12:00 | Programada | D2600011 Renata Ibarra | Valoración profesional |
| psicologo2 | En 2 días hábiles, 10:00 | Programada | D2600013 Andrea Montemayor | Completar el tamizaje (falta ASQ-A) |

Los alumnos `D26…` son **ficticios** y vienen de `docs/templates/tamizaje-demo.csv` y `tamizaje-demo-incompletos.csv`: impórtalos antes desde **Tamizajes → Importar respuestas**. Si falta alguno, el script avisa y no crea esa cita.

## Volver atrás

Restaura el respaldo que indicó el script (o el de antes de la demo). Nunca uses `docker compose down -v`: borra toda la base.
