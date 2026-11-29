#!/usr/bin/env bash
# Deja la base lista para la demo:
#  - citas relativas a hoy para psicologo y psicologo2;
#  - la importación EN VIVO preparada: borra los 3 alumnos ficticios de la corrida anterior y genera un CSV
#    con marcas temporales de HOY, para que al importarlo salgan como filas NUEVAS (no "Ya importada").
# Primero hace un respaldo con pg_dump FUERA del repo; si el respaldo falla, no toca la base.
# Uso (Git Bash, con los contenedores arriba):   bash scripts/demo/preparar-demo.sh
# Variables opcionales: DB_CONTAINER (tecnm-identity-postgres), BACKUP_DIR ($HOME/tecnm-backups)
# y DEMO_DIR ($HOME/tecnm-demo, donde queda el CSV para la importación en vivo).
set -euo pipefail

DB_CONTAINER="${DB_CONTAINER:-tecnm-identity-postgres}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/tecnm-backups}"
DEMO_DIR="${DEMO_DIR:-$HOME/tecnm-demo}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SQL="$HERE/preparar-demo.sql"
LIVE_TEMPLATE="$HERE/../../docs/templates/tamizaje-demo-en-vivo.csv"

mkdir -p "$BACKUP_DIR" "$DEMO_DIR"
BACKUP="$BACKUP_DIR/tecnm_identity_antes_de_preparar_demo_$(date +%Y%m%d_%H%M%S).sql"

echo "1/3 Respaldo: $BACKUP"
docker exec "$DB_CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' > "$BACKUP"
if ! grep -q "PostgreSQL database dump complete" "$BACKUP"; then
  echo "ERROR: el respaldo quedó incompleto. No se cambió nada en la base." >&2
  exit 1
fi
echo "    Respaldo completo ($(wc -c < "$BACKUP") bytes)."

echo "2/3 Preparando citas e importación en vivo (una sola transacción)…"
docker exec -i "$DB_CONTAINER" sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -q' < "$SQL"

# 3. CSV de la importación en vivo: el mismo contenido de la plantilla, con la marca temporal de cada fila
#    cambiada a hoy (hace 30, 20 y 10 minutos, hora de Monclova). Se toma la hora de la base para no depender
#    de la zona horaria del equipo.
echo "3/3 CSV para la importación en vivo…"
STAMPS="$(docker exec "$DB_CONTAINER" sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -c "SELECT to_char((now() AT TIME ZONE '"'"'America/Monterrey'"'"') - make_interval(mins => m), '"'"'DD/MM/YYYY HH24:MI:SS'"'"') FROM unnest(ARRAY[30, 20, 10]) AS m"')"
LIVE_CSV="$DEMO_DIR/tamizaje-en-vivo-$(date +%Y%m%d-%H%M).csv"
# La marca temporal es la primera columna y nunca lleva comillas: se reemplaza hasta la primera coma.
awk -v stamps="$STAMPS" 'BEGIN { n = split(stamps, s, "\n") }
  NR == 1 { print; next }
  { i++; if (i <= n) { sub(/^[^,]*/, s[i]) } print }' "$LIVE_TEMPLATE" > "$LIVE_CSV"
echo "    Listo: $LIVE_CSV"
echo "    Impórtalo en vivo desde Tamizajes → Importar respuestas: deben salir 3 filas nuevas (3 alumnos nuevos, 1 alerta crítica)."
echo "Para volver atrás, restaura el respaldo de arriba."
