#!/usr/bin/env bash
# Deja la agenda lista para la demo (citas relativas a hoy para psicologo y psicologo2).
# Primero hace un respaldo con pg_dump FUERA del repo; si el respaldo falla, no toca la base.
# Uso (Git Bash, con los contenedores arriba):   bash scripts/demo/preparar-demo.sh
# Variables opcionales: DB_CONTAINER (tecnm-identity-postgres) y BACKUP_DIR ($HOME/tecnm-backups).
set -euo pipefail

DB_CONTAINER="${DB_CONTAINER:-tecnm-identity-postgres}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/tecnm-backups}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SQL="$HERE/preparar-demo.sql"

mkdir -p "$BACKUP_DIR"
BACKUP="$BACKUP_DIR/tecnm_identity_antes_de_preparar_demo_$(date +%Y%m%d_%H%M%S).sql"

echo "1/2 Respaldo: $BACKUP"
docker exec "$DB_CONTAINER" sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' > "$BACKUP"
if ! grep -q "PostgreSQL database dump complete" "$BACKUP"; then
  echo "ERROR: el respaldo quedó incompleto. No se cambió nada en la base." >&2
  exit 1
fi
echo "    Respaldo completo ($(wc -c < "$BACKUP") bytes)."

echo "2/2 Preparando citas de demo (una sola transacción)…"
docker exec -i "$DB_CONTAINER" sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -q' < "$SQL"
echo "Listo. Para volver atrás, restaura el respaldo de arriba."
