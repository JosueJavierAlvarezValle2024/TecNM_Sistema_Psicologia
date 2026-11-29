# Preparar la base para una demo

`preparar-demo.sh` deja la base lista para ensayar o presentar la demo:

- **Agenda:** crea citas **relativas a hoy** para `psicologo` y `psicologo2`, con alumnos del CSV demo de tamizajes y de la plantilla.
- **Importación en vivo:** genera un CSV con 3 alumnos ficticios **nuevos** y marcas temporales de **hoy**, para que al importarlo en vivo salgan como filas nuevas (no "Ya importada").

Se puede correr las veces que quieras; cada vez reemplaza las citas demo y la importación en vivo de la corrida anterior.

## Cómo correrlo

Con los contenedores arriba, en **Git Bash** desde la raíz del repo:

```bash
bash scripts/demo/preparar-demo.sh
```

1. Hace un respaldo con `pg_dump` en `C:\Users\<tu usuario>\tecnm-backups\` (fuera del repo). Si el respaldo falla, no toca la base.
2. Aplica `preparar-demo.sql` en **una sola transacción**: si algo falla, no se guarda nada.
3. Muestra las citas demo que quedaron.
4. Genera `C:\Users\<tu usuario>\tecnm-demo\tamizaje-en-vivo-AAAAMMDD-HHMM.csv`, fuera del repo, a partir de `docs/templates/tamizaje-demo-en-vivo.csv`. La marca temporal de cada fila se cambia a hoy (hace 30, 20 y 10 minutos).

**Córrelo el mismo día de la demo y en horario de trabajo:** las citas de "hoy" se calculan desde la hora actual (unas horas antes y después). Si lo corres muy tarde, pueden caer de noche o al día siguiente.

## Qué hace y qué no

- Solo maneja dos cosas:
  - Las citas con la marca `created_by = 'script-demo@tecnm.example'`.
  - Los 3 alumnos de la importación en vivo: `I26999101`, `N24999102` y `E25999103`, con correo `@demo-en-vivo.invalid`.

  **No** modifica otros alumnos, tamizajes, importaciones ni aplicaciones, ni las citas que creaste desde la aplicación.
- Importación en vivo: borra a esos 3 alumnos de la corrida anterior, con sus respuestas, sus aplicaciones importadas y la importación que solo los contenía. Así vuelven a salir como **nuevos**.
  - Si alguno tiene citas o aplicaciones en consulta (se usó en un ensayo), no se borra y el script avisa.
  - Aun así, sus filas salen como respuestas nuevas, porque la marca temporal es de hoy.
- Días hábiles: "el día hábil anterior" y "el siguiente" saltan sábado y domingo.
- Si una cita demo ya tiene una aplicación ligada (aplicaste un instrumento desde ella en un ensayo), **no se borra** y el script avisa.
- Si una cita del plan chocaría con otra cita programada (del mismo psicólogo o del mismo alumno, como valida la Agenda), **no se crea** y el script avisa.
- Al final comprueba que no haya choques entre citas programadas; si los hubiera, deshace todo.

## Citas que crea

| Psicólogo | Cuándo | Estado | Alumno | Motivo |
| --- | --- | --- | --- | --- |
| psicologo | 2 días hábiles antes, 10:00 | Completada | I20260001 Ana Sofía López | Evaluación inicial |
| psicologo | Día hábil anterior, 09:00 | Cancelada | N24999002 Mateo Garza | Entrevista inicial |
| psicologo | Día hábil anterior, 12:00 | No asistió | I20240006 Alex Moreno | Seguimiento académico |
| psicologo | Hoy, 2 h antes de la hora actual | Programada | E25999005 Regina Elizondo | Valoración por alerta crítica en el tamizaje |
| psicologo | Hoy, 1 h después de la hora actual | Programada | M23999004 Santiago Villarreal | Valoración profesional |
| psicologo | Siguiente día hábil, 10:00 | Programada | I22999007 Ximena Siller | Valoración profesional |
| psicologo | En 2 días hábiles, 11:00 | Programada | G26999003 Camila Treviño | Seguimiento |
| psicologo | En 3 días hábiles, 09:00 | Programada | I20260001 Ana Sofía López | Seguimiento |
| psicologo2 | Día hábil anterior, 11:00 | Completada | M24999010 Leonardo Hernández | Psicoeducación y fortalecimiento |
| psicologo2 | Hoy, 1 h antes de la hora actual | Programada | G25999009 Sofía Martínez | Valoración por riesgo inmediato en el tamizaje |
| psicologo2 | Hoy, 2 h después de la hora actual | Programada | H24999006 Emiliano Zertuche | Primera entrevista |
| psicologo2 | Siguiente día hábil, 12:00 | Programada | E23999011 Renata Ibarra | Valoración profesional |
| psicologo2 | En 2 días hábiles, 10:00 | Programada | N24999013 Andrea Montemayor | Completar el tamizaje (falta ASQ-A) |

Los alumnos `…999…` son **ficticios** (matrícula: letra de la carrera + año de ingreso + `999` + número; ver `specs/student-number.spec.md`) y vienen de `docs/templates/tamizaje-demo.csv` y `tamizaje-demo-incompletos.csv`: impórtalos antes desde **Tamizajes → Importar respuestas**. Si falta alguno, el script avisa y no crea esa cita.

## Volver atrás

Restaura el respaldo que indicó el script (o el de antes de la demo). Nunca uses `docker compose down -v`: borra toda la base.

## Importación en vivo durante la demo

1. Corre `bash scripts/demo/preparar-demo.sh` el mismo día de la demo. Al final dice la ruta del CSV.
2. En la app: **Tamizajes → Importar respuestas** → elige ese CSV → **Revisar**. Debe mostrar:
   - **3 filas nuevas**,
   - **3 alumnos nuevos**,
   - **1 alerta crítica** (Lucía Benavides, PHQ-9A ítem 9) en "Revisar de inmediato".
3. **Confirmar**. Para repetir el ensayo, vuelve a correr el script: genera otro CSV con la hora nueva.

No uses `tamizaje-demo.csv` para la importación en vivo: esas respuestas ya están en la base y saldrían como "Ya importada".
