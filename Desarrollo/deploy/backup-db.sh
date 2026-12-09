#!/usr/bin/env bash
#
# Daily logical backup of the production PostgreSQL database.
#
# bootstrap-vm.sh installs a systemd timer that runs this script every day at
# 03:15 UTC. The deploy workflow copies it to /opt/agendapro/backup-db.sh.
#
# Dumps are written to /opt/agendapro/backups as custom-format files
# (pg_dump -Fc) and files older than KEEP_DAYS (default 7) are deleted.
#
# When BACKUP_S3_BUCKET is set, the dump is also encrypted with the GPG public
# key at BACKUP_GPG_PUBLIC_KEY and uploaded to that bucket through the AWS CLI
# Docker image using the instance role. The private key never lives on the VM;
# see Desarrollo/docs/pipeline-ci-cd.md for the restore procedure. When the
# variable is unset the script behaves exactly as before.
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/agendapro}"
BACKUP_DIR="${BACKUP_DIR:-$APP_DIR/backups}"
KEEP_DAYS="${KEEP_DAYS:-7}"
COMPOSE_FILE="$APP_DIR/docker-compose.prod.yml"
ENV_FILE="$APP_DIR/.env"
DB_ENV_FILE="${DB_ENV_FILE:-$APP_DIR/db.env}"
BACKUP_S3_BUCKET="${BACKUP_S3_BUCKET:-}"
BACKUP_GPG_PUBLIC_KEY="${BACKUP_GPG_PUBLIC_KEY:-$APP_DIR/backup-public.asc}"
AWS_CLI_IMAGE="${AWS_CLI_IMAGE:-amazon/aws-cli:2.37.9}"
AWS_REGION="${AWS_REGION:-us-east-2}"

umask 077
mkdir -p "$BACKUP_DIR"

run_aws() {
	local args=(--rm -v "$BACKUP_DIR:/backup:ro"
		-e "AWS_REGION=$AWS_REGION" -e "AWS_DEFAULT_REGION=$AWS_REGION")
	local endpoint=()
	if [ -n "${AWS_ACCESS_KEY_ID:-}" ]; then args+=(-e AWS_ACCESS_KEY_ID); fi
	if [ -n "${AWS_SECRET_ACCESS_KEY:-}" ]; then args+=(-e AWS_SECRET_ACCESS_KEY); fi
	if [ -n "${AWS_SESSION_TOKEN:-}" ]; then args+=(-e AWS_SESSION_TOKEN); fi
	if [ -n "${AWS_CLI_NETWORK:-}" ]; then args+=(--network "$AWS_CLI_NETWORK"); fi
	if [ -n "${AWS_ENDPOINT_URL:-}" ]; then endpoint=(--endpoint-url "$AWS_ENDPOINT_URL"); fi
	docker run "${args[@]}" "$AWS_CLI_IMAGE" "${endpoint[@]}" "$@"
}

upload_offsite() {
	local source=$1 stamp=$2
	local key="backups/${stamp:0:4}/${stamp:4:2}/agendapro-$stamp.dump.gpg"
	local remote_size local_size
	offsite_started=1
	enc="$BACKUP_DIR/.upload-$stamp.dump.gpg"
	if [ ! -r "$BACKUP_GPG_PUBLIC_KEY" ]; then
		printf 'Backup GPG public key file %s is missing; off-site backup aborted.\n' \
			"$BACKUP_GPG_PUBLIC_KEY" >&2
		exit 1
	fi
	gpg --batch --yes --trust-model always \
		--recipient-file "$BACKUP_GPG_PUBLIC_KEY" --encrypt < "$source" > "$enc"
	run_aws s3 cp "/backup/$(basename "$enc")" "s3://$BACKUP_S3_BUCKET/$key"
	remote_size=$(run_aws s3api head-object --bucket "$BACKUP_S3_BUCKET" \
		--key "$key" --query ContentLength --output text)
	remote_size=$(printf '%s' "$remote_size" | tr -d '[:space:]')
	local_size=$(stat -c %s "$enc")
	if [ "$remote_size" != "$local_size" ]; then
		printf 'Uploaded size %s does not match local size %s for %s.\n' \
			"$remote_size" "$local_size" "$key" >&2
		return 1
	fi
	rm -f "$enc"
	enc=''
	printf 'Backup uploaded to s3://%s/%s\n' "$BACKUP_S3_BUCKET" "$key"
}

if [ ! -f "$COMPOSE_FILE" ] || [ ! -f "$ENV_FILE" ] || [ ! -f "$DB_ENV_FILE" ]; then
	printf 'Compose or environment files are missing; backup skipped.\n' >&2
	exit 0
fi

if ! docker compose -f "$COMPOSE_FILE" \
		--env-file "$ENV_FILE" \
		--env-file "$DB_ENV_FILE" \
		ps --status running --services 2>/dev/null | grep -qx db; then
	printf 'Database service is not running; backup skipped.\n' >&2
	exit 0
fi

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
file="$BACKUP_DIR/db-$stamp.dump"
enc=''
offsite_started=0
cleanup() {
	local status=$?
	rm -f "${enc:-}"
	if [ "$status" -ne 0 ] && [ "$offsite_started" -eq 1 ]; then
		printf 'Off-site backup failed; local dump kept at %s\n' "$file" >&2
	fi
}
trap cleanup EXIT

# The variables expand inside the db container, not on the VM host.
# shellcheck disable=SC2016
docker compose -f "$COMPOSE_FILE" \
	--env-file "$ENV_FILE" \
	--env-file "$DB_ENV_FILE" \
	exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$file"

chmod 600 "$file"
find "$BACKUP_DIR" -type f -name 'db-*.dump' -mtime "+$((KEEP_DAYS - 1))" -delete
# Encrypted temp files left behind by a crashed upload are safe to drop after a
# day: the upload either finished (temp removed) or the local dump still exists.
find "$BACKUP_DIR" -type f -name '.upload-*.dump.gpg' -mtime +0 -delete
printf 'Backup written to %s\n' "$file"

if [ -n "$BACKUP_S3_BUCKET" ]; then
	upload_offsite "$file" "$stamp"
fi
