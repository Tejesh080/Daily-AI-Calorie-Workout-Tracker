#!/bin/bash
# A copy of the backend on this machine, for first-day.mjs and hard-cases.mjs: Postgres 16, Supabase's own auth server and the
# app's migrations. The auth server is built once from its source, with one change: Google is where FAKE_GOOGLE says.
set -e
D=/var/lib/postgresql/crtest; B=/usr/lib/postgresql/16/bin; H=$(dirname "$(readlink -f "$0")"); GT=${IPHONE_CHECK_DIR:-/tmp/iphone-check}
V=v1.11.1-0.20261222171625-513f51435e08
if [ ! -x "$GT/auth" ]; then
  mkdir -p "$GT" && cd "$GT" && (test -f go.mod || go mod init x) && GOTOOLCHAIN=auto go mod download "github.com/supabase/auth@$V"
  cp -r "$(go env GOMODCACHE)/github.com/supabase/auth@$V" src && chmod -R u+w src && cd src
  sed -i 's#^const IssuerGoogle = .*#var IssuerGoogle = os.Getenv("FAKE_GOOGLE")#; 0,/"context"/s//"context"\n\t"os"/' internal/api/provider/google.go
  go mod edit -dropreplace=github.com/joho/godotenv && GOFLAGS=-mod=mod go build -o ../auth .
fi
runuser -u postgres -- $B/pg_ctl -D $D stop -m immediate >/dev/null 2>&1 || true; rm -rf /var/lib/postgresql/crtest
runuser -u postgres -- $B/initdb -D $D -A trust -U postgres >/dev/null; runuser -u postgres -- $B/pg_ctl -D $D -o "-p 5499 -c listen_addresses=127.0.0.1 -c fsync=off" -l $D/log -w start >/dev/null
P="psql -q -h 127.0.0.1 -p 5499 -U postgres -v ON_ERROR_STOP=1"
$P <<'Q'
create role supabase_admin login createrole createdb replication bypassrls; create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role supabase_auth_admin noinherit createrole login; create schema auth authorization supabase_auth_admin; grant create on database postgres to supabase_auth_admin; alter user supabase_auth_admin set search_path = 'auth';
grant usage on schema auth to anon, authenticated, service_role; grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on functions to anon, authenticated, service_role; alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
Q
set -a; . $H/auth.env; set +a
(cd $GT/src && ../auth migrate > "$GT/migrate.log" 2>&1) || { tail -3 "$GT/migrate.log"; exit 1; }
$P -c "grant select, delete on auth.users to postgres; grant all on all tables in schema auth to postgres" 
for f in ${MIG:-$H/../../supabase/migrations/*.sql}; do $P -f $f || exit 1; done
$P -tc "select count(*) from auth.schema_migrations" | tr -d '\n'; echo " auth migrations, up"
