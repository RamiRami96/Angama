#!/bin/bash
set -e

if [ ! -s "$PGDATA/PG_VERSION" ]; then
    mkdir -p "$PGDATA" && chmod 700 "$PGDATA"
    psql "dbname=postgres replication=true" -c "DROP_REPLICATION_SLOT ${SLOT:-replica1}" 2>/dev/null || true
    pg_basebackup -D "$PGDATA" -R -X stream -C -S "${SLOT:-replica1}" --checkpoint=fast
fi

unset PGHOST PGPORT PGUSER PGPASSWORD
exec postgres "$@"
