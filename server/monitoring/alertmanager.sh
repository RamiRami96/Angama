#!/bin/sh
# Starts Alertmanager. It cannot read environment variables, so this writes the token and the chat ID to files.
set -e
umask 077

config=/etc/alertmanager/alertmanager.yml

if [ -z "$TELEGRAM_ALERT_CHAT_ID" ]; then
    echo 'TELEGRAM_ALERT_CHAT_ID is not set: alerts are sent to nobody' >&2
    sed 's/^  receiver: telegram$/  receiver: nobody/' "$config" > /tmp/alertmanager.yml
    config=/tmp/alertmanager.yml
elif [ -z "$TELEGRAM_BOT_TOKEN" ]; then
    echo 'TELEGRAM_ALERT_CHAT_ID needs TELEGRAM_BOT_TOKEN' >&2
    exit 1
elif ! printf '%s' "$TELEGRAM_ALERT_CHAT_ID" | grep -Eqx -e '-?[0-9]+'; then
    echo 'TELEGRAM_ALERT_CHAT_ID must be a number, see docs/telegram/runbook.md' >&2
    exit 1
else
    printf '%s' "$TELEGRAM_BOT_TOKEN" > /tmp/telegram-token
    printf '%s' "$TELEGRAM_ALERT_CHAT_ID" > /tmp/telegram-chat-id
fi

unset TELEGRAM_BOT_TOKEN
exec alertmanager --config.file="$config" --storage.path=/alertmanager --cluster.listen-address= "$@"
