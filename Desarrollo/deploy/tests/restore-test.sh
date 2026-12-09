#!/usr/bin/env bash
# Tests for restore-db.sh with a stubbed docker CLI. When the bucket has no
# encrypted dump the script must say so on stderr and exit non-zero instead of
# dying silently inside the `s3 ls | grep | tail` pipeline.
set -euo pipefail

restore="${RESTORE_SCRIPT:-$(cd "$(dirname "$0")/.." && pwd)/restore-db.sh}"
scratch=$(mktemp -d)
printf 'Test scratch: %s\n' "$scratch"
trap 'rm -rf -- "$scratch"' EXIT
mkdir "$scratch/bin"

cat > "$scratch/bin/docker" <<'STUB'
#!/usr/bin/env bash
set -eu
log=${CALL_LOG:?}
printf 'docker %s\n' "$*" >> "$log"
case "$*" in
  *" s3 ls "*) exit 0 ;;
  *) exit 97 ;;
esac
STUB
chmod +x "$scratch/bin/docker"
export PATH="$scratch/bin:$PATH"

failures=0
app="$scratch/app"
mkdir -p "$app"
touch "$app/docker-compose.prod.yml" "$app/.env" "$app/db.env"
printf 'PRIVATE KEY MATERIAL\n' > "$app/backup-private.asc"

export APP_DIR="$app"
export BACKUP_S3_BUCKET=bucket-for-tests
export CALL_LOG="$scratch/calls"
: > "$CALL_LOG"

status=0
bash "$restore" --private-key "$app/backup-private.asc" \
  > "$scratch/output" 2>&1 || status=$?

ok=true
[[ $status != 0 ]] || ok=false
grep -Fq 'No encrypted backups found' "$scratch/output" || ok=false
# No secret or key material may be printed.
grep -Fq 'PRIVATE KEY MATERIAL' "$scratch/output" && ok=false

if "$ok"; then
  printf 'PASS no-backups\n'
else
  printf 'FAIL no-backups: exit=%s\n' "$status"
  sed 's/^/  | /' "$scratch/output"
  failures=1
fi
exit "$failures"
