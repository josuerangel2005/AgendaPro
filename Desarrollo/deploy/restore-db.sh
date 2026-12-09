#!/usr/bin/env bash
#
# Restore a production PostgreSQL backup downloaded from the off-site S3
# bucket and encrypted with GPG.
#
# The encrypted dump is fetched with the pinned AWS CLI Docker image (instance
# role; no access keys in files) and decrypted with a GPG private key passed at
# run time. Decrypted data and the imported keyring live in a temporary
# directory that is removed on exit; the private key is never stored on the VM.
#
# Restoring into production requires an explicit --target production --yes.
# By default the dump goes into a throwaway database so the restore can be
# verified without touching the live data.
#
# Usage:
#   restore-db.sh --private-key <file> [--s3-key <key>] [--target <db>] [--yes]
#   restore-db.sh --private-key backup-private.asc --target production --yes
#
# Environment:
#   APP_DIR             Application directory (default /opt/agendapro)
#   BACKUP_S3_BUCKET    Bucket that holds the encrypted dumps (required)
#   AWS_CLI_IMAGE       AWS CLI Docker image (default amazon/aws-cli:2.37.9)
#   AWS_REGION          AWS region (default us-east-2)
#   RESTORE_REPORT_TABLES Tables whose row counts are reported after restore
#                       (default: clinicas pacientes citas procedimientos usuarios)
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/agendapro}"
COMPOSE_FILE="$APP_DIR/docker-compose.prod.yml"
ENV_FILE="$APP_DIR/.env"
DB_ENV_FILE="${DB_ENV_FILE:-$APP_DIR/db.env}"
BACKUP_S3_BUCKET="${BACKUP_S3_BUCKET:-}"
AWS_CLI_IMAGE="${AWS_CLI_IMAGE:-amazon/aws-cli:2.37.9}"
AWS_REGION="${AWS_REGION:-us-east-2}"
RESTORE_REPORT_TABLES="${RESTORE_REPORT_TABLES:-clinicas pacientes citas procedimientos usuarios}"

private_key=''
s3_key=''
target='agendapro_restore'
confirm=false

usage() {
	sed -n '2,30p' "$0" | sed 's/^# \{0,1\}//'
}

while [ "$#" -gt 0 ]; do
	case "$1" in
	--private-key)
		[ "$#" -ge 2 ] || { printf 'Missing value for --private-key.\n' >&2; exit 2; }
		private_key=$2
		shift 2
		;;
	--s3-key)
		[ "$#" -ge 2 ] || { printf 'Missing value for --s3-key.\n' >&2; exit 2; }
		s3_key=$2
		shift 2
		;;
	--target)
		[ "$#" -ge 2 ] || { printf 'Missing value for --target.\n' >&2; exit 2; }
		target=$2
		shift 2
		;;
	--yes) confirm=true; shift ;;
	-h | --help) usage; exit 0 ;;
	*) printf 'Unknown argument: %s\n' "$1" >&2; usage >&2; exit 2 ;;
	esac
done

if [ -z "$private_key" ] || [ ! -r "$private_key" ]; then
	printf 'A readable GPG private key file is required (--private-key).\n' >&2
	exit 2
fi
if [ -z "$BACKUP_S3_BUCKET" ]; then
	printf 'BACKUP_S3_BUCKET is not set; nothing to download.\n' >&2
	exit 2
fi
if [ "$target" = 'production' ] && [ "$confirm" != true ]; then
	printf 'Restoring over production requires --target production --yes.\n' >&2
	exit 2
fi
if [ ! -f "$COMPOSE_FILE" ] || [ ! -f "$ENV_FILE" ] || [ ! -f "$DB_ENV_FILE" ]; then
	printf 'Compose or environment files are missing; restore aborted.\n' >&2
	exit 1
fi

work=$(mktemp -d)
umask 077
encrypted="$work/backup.dump.gpg"
dump="$work/backup.dump"
export GNUPGHOME="$work/gnupg"
cleanup() {
	rm -rf -- "$work"
}
trap cleanup EXIT

run_aws() {
	local args=(--rm -v "$work:/backup"
		-e "AWS_REGION=$AWS_REGION" -e "AWS_DEFAULT_REGION=$AWS_REGION")
	local endpoint=()
	if [ -n "${AWS_ACCESS_KEY_ID:-}" ]; then args+=(-e AWS_ACCESS_KEY_ID); fi
	if [ -n "${AWS_SECRET_ACCESS_KEY:-}" ]; then args+=(-e AWS_SECRET_ACCESS_KEY); fi
	if [ -n "${AWS_SESSION_TOKEN:-}" ]; then args+=(-e AWS_SESSION_TOKEN); fi
	if [ -n "${AWS_CLI_NETWORK:-}" ]; then args+=(--network "$AWS_CLI_NETWORK"); fi
	if [ -n "${AWS_ENDPOINT_URL:-}" ]; then endpoint=(--endpoint-url "$AWS_ENDPOINT_URL"); fi
	docker run "${args[@]}" "$AWS_CLI_IMAGE" "${endpoint[@]}" "$@"
}

docker_compose_db() {
	docker compose -f "$COMPOSE_FILE" \
		--env-file "$ENV_FILE" \
		--env-file "$DB_ENV_FILE" \
		exec -T "$@"
}

if [ -z "$s3_key" ]; then
	# No matching key makes grep fail; under pipefail that would abort before
	# the explicit "No encrypted backups found" message below.
	s3_key=$(run_aws s3 ls "s3://$BACKUP_S3_BUCKET/backups/" --recursive |
		awk '{print $NF}' | grep -E '\.dump\.gpg$' | sort | tail -n 1 || true)
	if [ -z "$s3_key" ]; then
		printf 'No encrypted backups found under s3://%s/backups/.\n' "$BACKUP_S3_BUCKET" >&2
		exit 1
	fi
fi

printf 'Downloading s3://%s/%s\n' "$BACKUP_S3_BUCKET" "$s3_key"
run_aws s3 cp "s3://$BACKUP_S3_BUCKET/$s3_key" "/backup/$(basename "$encrypted")"

mkdir -p "$GNUPGHOME"
chmod 700 "$GNUPGHOME"
printf 'Decrypting backup with %s\n' "$private_key"
gpg --batch --yes --import "$private_key"
gpg --batch --yes --decrypt --output "$dump" "$encrypted"

restore_target=$target
if [ "$target" = 'production' ]; then
	printf 'Restoring over the production database (confirmed).\n'
	restore_target=''
else
	printf 'Recreating throwaway database %s\n' "$target"
	# shellcheck disable=SC2016
	docker_compose_db -e "RESTORE_TARGET=$target" db sh -c '
		psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
			-c "DROP DATABASE IF EXISTS \"$RESTORE_TARGET\";" \
			-c "CREATE DATABASE \"$RESTORE_TARGET\";"
	'
fi

printf 'Restoring into %s\n' "$target"
# shellcheck disable=SC2016
docker_compose_db -e "RESTORE_TARGET=$restore_target" db sh -c '
	pg_restore -U "$POSTGRES_USER" -d "${RESTORE_TARGET:-$POSTGRES_DB}" \
		--clean --if-exists --no-owner --no-privileges
' < "$dump"

printf 'Row counts after restore:\n'
for table in $RESTORE_REPORT_TABLES; do
	count=$(docker_compose_db -e "RESTORE_TARGET=$restore_target" \
		-e "SQL=SELECT count(*) FROM \"$table\";" db sh -c '
			psql -U "$POSTGRES_USER" -d "${RESTORE_TARGET:-$POSTGRES_DB}" -tAc "$SQL"
		' 2>/dev/null) || count=''
	if [ -n "$count" ]; then
		printf '  %s: %s rows\n' "$table" "$count"
	else
		printf '  %s: absent (skipped)\n' "$table"
	fi
done
printf 'Restore finished.\n'
