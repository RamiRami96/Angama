#!/bin/bash
# Starts a read replica. The first time it copies the whole primary (PGHOST, PGPORT, PGUSER, PGPASSWORD).
# Extra arguments go to postgres.
set -e

if [ ! -s "$PGDATA/PG_VERSION" ]; then
    mkdir -p "$PGDATA" && chmod 700 "$PGDATA"
    # A slot left by a replica that was removed would stop the copy. A slot that is in use cannot be dropped.
    psql "dbname=postgres replication=true" -c "DROP_REPLICATION_SLOT ${SLOT:-replica1}" 2>/dev/null || true
    # -R: write the settings that make it follow the primary. -C -S: create a slot, so the primary keeps the WAL it still needs
    pg_basebackup -D "$PGDATA" -R -X stream -C -S "${SLOT:-replica1}" --checkpoint=fast
fi

unset PGHOST PGPORT PGUSER PGPASSWORD
exec postgres "$@"
