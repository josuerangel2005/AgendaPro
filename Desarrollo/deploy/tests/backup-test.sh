#!/usr/bin/env bash
# Tests for backup-db.sh with fake docker and gpg CLIs. The local dump must always
# survive; the off-site copy only happens when BACKUP_S3_BUCKET is set.
set -euo pipefail

backup="${BACKUP_SCRIPT:-$(cd "$(dirname "$0")/.." && pwd)/backup-db.sh}"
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
  *" ps --status running --services"*) printf 'db\n' ;;
  *" exec -T db sh -c "*) printf 'PGDUMP-CONTENT\n' ;;
  run\ *)
    hostdir='' argfile=''
    for arg in "$@"; do
      case "$arg" in
        *:/backup:ro) hostdir=${arg%%:/backup:ro*} ;;
        /backup/*) argfile=$arg ;;
      esac
    done
    case "$*" in
      *" s3 cp "*)
        [[ $SCENARIO != upload-fails ]] || exit 1
        stat -c %s "$hostdir/${argfile#/backup/}" > "$log.size" ;;
      *" s3api head-object "*)
        size=$(cat "$log.size" 2>/dev/null || printf 0)
        [[ $SCENARIO != head-mismatch ]] || size=$((size + 1))
        printf '%s\n' "$size" ;;
      *) exit 98 ;;
    esac ;;
  *) exit 97 ;;
esac
STUB
cat > "$scratch/bin/gpg" <<'STUB'
#!/usr/bin/env bash
set -eu
log=${CALL_LOG:?}
printf 'gpg %s\n' "$*" >> "$log"
[[ $SCENARIO != gpg-fails ]] || exit 2
cat
STUB
chmod +x "$scratch/bin/"*
export PATH="$scratch/bin:$PATH"

failures=0
for scenario in disabled happy upload-fails gpg-fails head-mismatch key-missing stale-upload; do
  export SCENARIO="$scenario" APP_DIR="$scratch/$scenario"
  export CALL_LOG="$scratch/$scenario.calls"
  mkdir -p "$APP_DIR"
  : > "$CALL_LOG"
  touch "$APP_DIR/docker-compose.prod.yml" "$APP_DIR/.env"
  printf 'POSTGRES_USER=user\nPOSTGRES_PASSWORD=pass\nPOSTGRES_DB=db\n' > "$APP_DIR/db.env"
  printf 'PUBLIC KEY MATERIAL\n' > "$APP_DIR/backup-public.asc"
  if [[ $scenario == stale-upload ]]; then
    mkdir -p "$APP_DIR/backups"
    : > "$APP_DIR/backups/.upload-old.dump.gpg"
    touch -d '2 days ago' "$APP_DIR/backups/.upload-old.dump.gpg"
  fi
  unset BACKUP_S3_BUCKET AWS_ENDPOINT_URL AWS_CLI_NETWORK
  export BACKUP_GPG_PUBLIC_KEY="$APP_DIR/backup-public.asc"
  case "$scenario" in
    disabled|stale-upload) ;;
    key-missing) export BACKUP_S3_BUCKET=bucket-for-tests BACKUP_GPG_PUBLIC_KEY="$APP_DIR/missing.asc" ;;
    *) export BACKUP_S3_BUCKET=bucket-for-tests ;;
  esac
  status=0
  bash "$backup" > "$APP_DIR/output" 2>&1 || status=$?
  dumps=$(find "$APP_DIR/backups" -maxdepth 1 -name 'db-*.dump' 2>/dev/null | wc -l)
  leftovers=$(find "$APP_DIR/backups" -maxdepth 1 -name '.upload-*' 2>/dev/null | wc -l)
  ok=true
  case "$scenario" in
    disabled)
      [[ $status == 0 && $dumps == 1 ]] || ok=false
      grep -Fq 'Backup written to' "$APP_DIR/output" || ok=false
      grep -Eq '^(gpg |docker run )' "$CALL_LOG" && ok=false
      ;;
    stale-upload)
      # A crashed upload leaves .upload-*.dump.gpg behind; older than a day it
      # is stale and must be removed, while the fresh local dump stays.
      [[ $status == 0 && $dumps == 1 && $leftovers == 0 ]] || ok=false
      [[ ! -e "$APP_DIR/backups/.upload-old.dump.gpg" ]] || ok=false
      ;;
    happy)
      keys=$(grep -oE 'backups/[0-9]{4}/[0-9]{2}/agendapro-[0-9]{8}T[0-9]{6}Z\.dump\.gpg' "$CALL_LOG" || true)
      [[ $status == 0 && $dumps == 1 && $leftovers == 0 ]] || ok=false
      [[ $(printf '%s\n' "$keys" | wc -l) == 2 ]] || ok=false
      [[ $(printf '%s\n' "$keys" | sort -u | wc -l) == 1 ]] || ok=false
      grep -Fq -- "--recipient-file $APP_DIR/backup-public.asc" "$CALL_LOG" || ok=false
      grep -Eq 'gpg .*--encrypt' "$CALL_LOG" || ok=false
      grep -Fq 's3 cp' "$CALL_LOG" || ok=false
      grep -Fq 's3api head-object' "$CALL_LOG" || ok=false
      grep -Fq 'Backup uploaded to s3://bucket-for-tests/backups/' "$APP_DIR/output" || ok=false
      ;;
    upload-fails|gpg-fails|head-mismatch)
      [[ $status != 0 && $dumps == 1 && $leftovers == 0 ]] || ok=false
      if [[ $scenario == gpg-fails ]]; then
        grep -Fq 's3 cp' "$CALL_LOG" && ok=false
      fi
      ;;
    key-missing)
      [[ $status != 0 && $dumps == 1 ]] || ok=false
      grep -Fq 'public key file' "$APP_DIR/output" || ok=false
      grep -Fq 'gpg ' "$CALL_LOG" && ok=false
      ;;
  esac
  # No scenario may echo secret material or the public key contents.
  grep -Fq 'PUBLIC KEY MATERIAL' "$APP_DIR/output" && ok=false
  if "$ok"; then
    printf 'PASS %s\n' "$scenario"
  else
    printf 'FAIL %s: exit=%s dumps=%s leftovers=%s\n' "$scenario" "$status" "$dumps" "$leftovers"
    sed 's/^/  | /' "$APP_DIR/output"
    sed 's/^/  > /' "$CALL_LOG"
    failures=1
  fi
done
exit "$failures"
