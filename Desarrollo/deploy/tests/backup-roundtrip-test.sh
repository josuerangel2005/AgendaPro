#!/usr/bin/env bash
# End-to-end round-trip for the off-site backup path.
#
# Starts a disposable PostgreSQL database and an S3-compatible test server
# (Adobe s3mock, pinned), generates a throwaway GPG key pair, seeds rows, runs
# backup-db.sh with BACKUP_S3_BUCKET, then runs restore-db.sh into a fresh
# database and compares the row counts. It never contacts AWS: the S3 client
# talks to the local test server through --endpoint-url.
#
# MinIO images are no longer published on Docker Hub/quay, so the pinned
# adobe/s3mock image stands in as the S3-compatible server; this is the only
# deviation from the brief and is recorded in odd/briefs/T1-result.md.
set -euo pipefail

deploy_dir=$(cd "$(dirname "$0")/.." && pwd)
backup="$deploy_dir/backup-db.sh"
restore="$deploy_dir/restore-db.sh"

suffix="$$-$(date -u +%s)"
scratch=$(mktemp -d)
app="$scratch/app-$suffix"
s3mock_name="agendapro-s3mock-$suffix"
s3mock_image="adobe/s3mock:5.2.3"
aws_image="amazon/aws-cli:2.37.9"
bucket="agendapro-backups-test"
seed_counts="clinicas=2 pacientes=3 citas=4 procedimientos=1 usuarios=5"
failures=0

printf 'Test scratch: %s\n' "$scratch"

free_port() {
	python3 - <<'PY'
import socket
s = socket.socket()
s.bind(("127.0.0.1", 0))
print(s.getsockname()[1])
s.close()
PY
}

db_port=$(free_port)
s3_port=$(free_port)

cleanup() {
	docker compose -f "$app/docker-compose.prod.yml" down -v --remove-orphans >/dev/null 2>&1 || true
	docker rm -f "$s3mock_name" >/dev/null 2>&1 || true
	printf 'Scratch kept at %s\n' "$scratch"
}
trap cleanup EXIT

fail() {
	printf 'FAIL %s\n' "$*"
	failures=$((failures + 1))
}

mkdir -p "$app/backups"
cat > "$app/db.env" <<'EOF'
POSTGRES_USER=agendapro
POSTGRES_PASSWORD=agendapro
POSTGRES_DB=agendapro
EOF
cat > "$app/.env" <<'EOF'
API_IMAGE=ghcr.io/josuerangel2005/agendapro/api
API_TAG=test
API_DOMAIN=test.invalid
EOF
cat > "$app/docker-compose.prod.yml" <<EOF
services:
  db:
    image: postgres:16-alpine
    env_file: db.env
    ports:
      - "127.0.0.1:${db_port}:5432"
EOF

printf 'Starting database and S3 test server\n'
docker compose -f "$app/docker-compose.prod.yml" up -d --quiet-pull >/dev/null
docker run -d --name "$s3mock_name" -p "127.0.0.1:${s3_port}:9090" "$s3mock_image" >/dev/null

ready=false
for _ in $(seq 1 60); do
	if docker compose -f "$app/docker-compose.prod.yml" exec -T db \
		pg_isready -U agendapro -d agendapro >/dev/null 2>&1; then
		ready=true
		break
	fi
	sleep 1
done
[ "$ready" = true ] || { printf 'FAIL database never became ready\n'; exit 1; }

export AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_DEFAULT_REGION=us-east-2
if ! aws --endpoint-url "http://127.0.0.1:${s3_port}" s3 mb "s3://$bucket" >/dev/null; then
	printf 'FAIL could not create test bucket\n'
	exit 1
fi

printf 'Seeding rows\n'
# shellcheck disable=SC2016
docker compose -f "$app/docker-compose.prod.yml" exec -T db \
	psql -U agendapro -d agendapro -v ON_ERROR_STOP=1 <<'SQL' >/dev/null
CREATE TABLE clinicas (id serial PRIMARY KEY, nombre text NOT NULL);
CREATE TABLE pacientes (id serial PRIMARY KEY, nombre text NOT NULL);
CREATE TABLE citas (id serial PRIMARY KEY, motivo text NOT NULL);
CREATE TABLE procedimientos (id serial PRIMARY KEY, nombre text NOT NULL);
CREATE TABLE usuarios (id serial PRIMARY KEY, email text NOT NULL);
INSERT INTO clinicas (nombre) VALUES ('Central'), ('Norte');
INSERT INTO pacientes (nombre) VALUES ('Ana'), ('Beto'), ('Carla');
INSERT INTO citas (motivo) VALUES ('control'), ('limpieza'), ('extraccion'), ('ortodoncia');
INSERT INTO procedimientos (nombre) VALUES ('limpieza');
INSERT INTO usuarios (email) VALUES ('a@test.invalid'), ('b@test.invalid'), ('c@test.invalid'), ('d@test.invalid'), ('e@test.invalid');
SQL

printf 'Building throwaway GPG key pair\n'
export GNUPGHOME="$scratch/gnupg"
mkdir -p "$GNUPGHOME"
chmod 700 "$GNUPGHOME"
gpg --batch --pinentry-mode loopback --passphrase '' \
	--quick-generate-key 'AgendaPro Backup Test <backup-test@example.invalid>' rsa2048 encr 1y >/dev/null 2>&1
gpg --batch --armor --export 'backup-test@example.invalid' > "$scratch/backup-public.asc"
gpg --batch --pinentry-mode loopback --passphrase '' --armor --export-secret-keys \
	'backup-test@example.invalid' > "$scratch/backup-private.asc"
unset GNUPGHOME

printf 'Running backup-db.sh\n'
if ! APP_DIR="$app" \
	BACKUP_S3_BUCKET="$bucket" \
	BACKUP_GPG_PUBLIC_KEY="$scratch/backup-public.asc" \
	AWS_CLI_IMAGE="$aws_image" \
	AWS_ENDPOINT_URL="http://127.0.0.1:${s3_port}" \
	AWS_CLI_NETWORK=host \
	bash "$backup" > "$scratch/backup.out" 2>&1; then
	fail "backup-db.sh exited non-zero"
	sed 's/^/  | /' "$scratch/backup.out"
	exit 1
fi

objects=$(aws --endpoint-url "http://127.0.0.1:${s3_port}" s3 ls "s3://$bucket/backups/" --recursive |
	grep -cE 'agendapro-[0-9]{8}T[0-9]{6}Z\.dump\.gpg$' || true)
[ "$objects" = 1 ] || fail "expected 1 encrypted object, found $objects"

printf 'Running restore-db.sh\n'
if ! APP_DIR="$app" \
	BACKUP_S3_BUCKET="$bucket" \
	RESTORE_REPORT_TABLES="clinicas pacientes citas procedimientos usuarios" \
	AWS_CLI_IMAGE="$aws_image" \
	AWS_ENDPOINT_URL="http://127.0.0.1:${s3_port}" \
	AWS_CLI_NETWORK=host \
	bash "$restore" --private-key "$scratch/backup-private.asc" \
	> "$scratch/restore.out" 2>&1; then
	fail "restore-db.sh exited non-zero"
	sed 's/^/  | /' "$scratch/restore.out"
	exit 1
fi

for pair in $seed_counts; do
	table=${pair%%=*}
	want=${pair#*=}
	got=$(grep -E "^  ${table}: " "$scratch/restore.out" | grep -oE '[0-9]+' || true)
	if [ "$got" = "$want" ]; then
		printf 'PASS %s rows=%s\n' "$table" "$got"
	else
		fail "$table rows expected $want, got ${got:-missing}"
		sed 's/^/  | /' "$scratch/restore.out"
	fi
done

if [ "$failures" -eq 0 ]; then
	printf 'PASS roundtrip\n'
else
	printf '%s failure(s)\n' "$failures"
fi
exit "$failures"
