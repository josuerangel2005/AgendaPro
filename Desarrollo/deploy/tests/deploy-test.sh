#!/usr/bin/env bash
set -euo pipefail

deploy="${DEPLOY_SCRIPT:-$(cd "$(dirname "$0")/.." && pwd)/deploy.sh}"
scratch=$(mktemp -d)
printf 'Test scratch: %s\n' "$scratch"
trap 'rm -rf -- "$scratch"' EXIT
mkdir "$scratch/bin"

cat > "$scratch/bin/docker" <<'STUB'
#!/usr/bin/env bash
set -eu
if [[ $1 == pull ]]; then
  [[ $SCENARIO != pull && $SCENARIO != local-* ]] || exit 97
  [[ $2 != example/api:new || $SCENARIO != pull ]]
elif [[ $1 == image ]]; then
  [[ $SCENARIO != local-missing ]]
elif [[ $1 == inspect ]]; then
  tag=$(sed -n 's/^API_TAG=//p' "$APP_DIR/.env")
  if [[ $SCENARIO == wrong-image && $tag == new ]]; then tag=old; fi
  printf 'example/api:%s\n' "$tag"
else
  shift 7 # compose -f FILE --env-file FILE --env-file FILE
  [[ -n ${API_TAG:-$(sed -n 's/^API_TAG=//p' "$APP_DIR/.env")} ]] || exit 98
  case "$1" in
    ps)
      if [[ $* == *" -q api" ]]; then echo api-id
      elif [[ $SCENARIO != first ]]; then echo db
      fi ;;
    up)
      [[ $SCENARIO != up ]] ;;
    exec)
      case "$*" in
        *pg_dump*) echo dump; [[ $SCENARIO != dump ]] ;;
        *psql*) echo "$*" >> "$APP_DIR/psql"; cat >> "$APP_DIR/psql" ;;
        *) exit 99 ;;
      esac ;;
    *) exit 99 ;;
  esac
fi
STUB
printf '#!/usr/bin/env bash\nexit 0\n' > "$scratch/bin/curl"
chmod +x "$scratch/bin/"*
export PATH="$scratch/bin:$PATH"
failures=0
for scenario in pull wrong-image up dump happy first rollback local-missing local-present; do
  export SCENARIO="$scenario" APP_DIR="$scratch/$scenario"
  mkdir -p "$APP_DIR/state"
  touch "$APP_DIR/docker-compose.prod.yml" "$APP_DIR/db.env"
  # deploy.sh refreshes api.env from Doppler before bringing the stack up.
  printf '#!/usr/bin/env bash\ntouch "$APP_DIR/synced"\n' > "$APP_DIR/sync-secrets.sh"
  chmod +x "$APP_DIR/sync-secrets.sh"
  printf 'API_IMAGE=example/api\nAPI_TAG=old\n' > "$APP_DIR/.env"
  if [[ $scenario == first ]]; then sed -i "s/^API_TAG=.*/API_TAG=/" "$APP_DIR/.env"; else echo old > "$APP_DIR/state/current_tag"; fi
  args=(new)
  if [[ $scenario == rollback ]]; then
    echo older > "$APP_DIR/state/previous_tag"
    args=(--rollback)
  fi
  status=0
  if [[ $scenario == local-* ]]; then export DEPLOY_PULL=never; else unset DEPLOY_PULL; fi
  bash "$deploy" "${args[@]}" > "$APP_DIR/output" 2>&1 || status=$?
  current=$(cat "$APP_DIR/state/current_tag" 2>/dev/null || true)
  previous=$(cat "$APP_DIR/state/previous_tag" 2>/dev/null || true)
  expected_status=1 expected_current=old expected_previous=''
  case "$scenario" in
    happy) expected_status=0 expected_current=new expected_previous=old ;;
    first) expected_status=0 expected_current=new ;;
    rollback) expected_status=0 expected_current=older expected_previous=old ;;
    local-present) expected_status=0 expected_current=new expected_previous=old ;;
  esac
  ok=true
  if [[ $status != "$expected_status" || $current != "$expected_current" || $previous != "$expected_previous" ]]; then
    ok=false
  fi
  if [[ $expected_status == 0 ]]; then
    for table in flyway_schema_history roles; do
      grep -Fq "REVOKE INSERT, UPDATE, DELETE ON public.$table FROM agendapro_app;" "$APP_DIR/psql" 2>/dev/null || ok=false
    done
    grep -Fq 'ON_ERROR_STOP=1' "$APP_DIR/psql" 2>/dev/null || ok=false
    [[ -f $APP_DIR/synced ]] || ok=false
  fi
  if "$ok"; then
    printf 'PASS %s\n' "$scenario"
  else
    printf 'FAIL %s: exit=%s current=%s previous=%s or missing expected REVOKE or secrets sync\n' "$scenario" "$status" "$current" "$previous"
    failures=1
  fi
done
exit "$failures"
