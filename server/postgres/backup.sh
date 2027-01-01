#!/bin/sh
# Saves the database to /backups. PGHOST, PGUSER, PGPASSWORD and PGDATABASE say which one.
#   backup.sh          a backup every 24 hours, the old ones are deleted
#   backup.sh now      one backup at once
#   backup.sh test     restores the newest backup into a second database and compares the numbers
#   backup.sh latest   writes the newest backup to the output, to copy it to another computer
set -eu
umask 077 # the files hold names, Telegram IDs and messages

DIR=${BACKUP_DIR:-/backups}
KEEP_DAYS=14

latest() {
    file=$(find "$DIR" -name "$PGDATABASE-*.dump" | sort | tail -n 1)
    [ -n "$file" ] || { echo 'There is no backup yet' >&2; return 1; }
    echo "$file"
}

backup() {
    file="$DIR/$PGDATABASE-$(date -u +%Y%m%d-%H%M%S).dump"

    # The name ends with .dump only when the file is complete.
    if pg_dump -Fc -f "$file.part" && pg_restore --list "$file.part" > /dev/null && mv "$file.part" "$file"; then
        echo "Saved $file"
        find "$DIR" -name "$PGDATABASE-*.dump" -mmin "+$((KEEP_DAYS * 24 * 60))" -exec rm {} +
    else
        rm -f "$file.part"
        echo 'The backup failed' >&2
        return 1
    fi
}

# Alertmanager sends it to Telegram. The argument: in how many seconds the alert is over, 0 for now.
alert() {
    ends=$(date -u -d "@$(($(date +%s) + $1))" +%Y-%m-%dT%H:%M:%SZ)
    wget -q -O /dev/null -T 10 --header 'Content-Type: application/json' \
        --post-data "[{\"labels\":{\"alertname\":\"BackupFailed\"},\"annotations\":{\"summary\":\"The database backup failed, look at the logs of backup\"},\"endsAt\":\"$ends\"}]" \
        "$ALERTMANAGER_URL/api/v2/alerts" || echo 'Alertmanager does not answer' >&2
}

count() {
    psql -d "$1" -Atc 'SELECT (SELECT count(*) FROM "User"), (SELECT count(*) FROM "Club"), (SELECT count(*) FROM "Application")'
}

test_restore() {
    file=$(latest)
    check="${PGDATABASE}_check"
    trap 'dropdb --if-exists "$check"' EXIT
    dropdb --if-exists "$check"
    createdb "$check"
    pg_restore -d "$check" --exit-on-error "$file"
    echo "Restored $file"
    echo "users|clubs|requests in the backup: $(count "$check")"
    echo "users|clubs|requests now:           $(count "$PGDATABASE")"
}

case "${1:-daily}" in
    now) backup ;;
    test) test_restore ;;
    latest) file=$(latest) && cat "$file" ;;
    daily)
        trap 'exit 0' TERM INT
        failed=
        while :; do
            # Looks at the files and not at the clock, so a restart neither skips a backup nor makes one too many.
            if [ -z "$(find "$DIR" -name "$PGDATABASE-*.dump" -mmin -1440)" ]; then
                if backup; then
                    [ -z "$failed" ] || alert 0
                    failed=
                else
                    alert 86400
                    failed=yes
                fi
            fi
            sleep 600 & # with wait, so that docker stop does not have to wait
            wait $!
        done
        ;;
    *) sed -n 's/^#   //p' "$0" >&2; exit 1 ;;
esac
