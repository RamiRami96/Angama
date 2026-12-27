SET LOCAL lock_timeout = '5s';

-- The old table becomes the partition of everything before this date. It is 1 to 2 months away,
-- so the old servers can go on writing. NOT VALID: checks new rows only, so the strong lock is held for a moment.
DO $$ BEGIN
    EXECUTE format('ALTER TABLE "Notification" ADD CONSTRAINT "Notification_legacy_check" CHECK ("createdAt" < %L) NOT VALID',
        date_trunc('month', NOW() AT TIME ZONE 'UTC') + INTERVAL '2 months');
END $$;
