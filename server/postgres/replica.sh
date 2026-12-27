#!/bin/bash
# Starts a read replica. The first time it copies the whole primary (PGHOST, PGPORT, PGUSER, PGPASSWORD).
# Extra arguments go to postgres.
set -e

if [ ! -s "$PGDATA/PG_VERSION" ]; then
    mkdir -p "$PGDATA" && chmod 700 "$PGDATA"
    # -R: write the settings that make it follow the primary. -C -S: create a slot, so the primary keeps the WAL it still needs
    pg_basebackup -D "$PGDATA" -R -X stream -C -S "${SLOT:-replica1}" --checkpoint=fast
fi

unset PGHOST PGPORT PGUSER PGPASSWORD
exec postgres "$@"
