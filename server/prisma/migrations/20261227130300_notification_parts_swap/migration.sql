SET LOCAL lock_timeout = '5s';

-- "User" first, like deleting a user does, so the two cannot deadlock.
LOCK TABLE "User" IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE "Notification" IN ACCESS EXCLUSIVE MODE;

-- The old table keeps its rows and indexes, nothing is copied.
ALTER TABLE "Notification" RENAME TO "Notification_legacy";
ALTER TABLE "Notification_legacy" DROP CONSTRAINT "Notification_pkey";
ALTER TABLE "Notification_legacy" ADD CONSTRAINT "Notification_legacy_pkey" PRIMARY KEY USING INDEX "Notification_legacy_pkey";
ALTER INDEX "Notification_userId_createdAt_idx" RENAME TO "Notification_legacy_userId_createdAt_idx";
ALTER INDEX "Notification_unread_idx" RENAME TO "Notification_legacy_unread_idx";

CREATE TABLE "Notification" (LIKE "Notification_legacy" INCLUDING DEFAULTS) PARTITION BY RANGE ("createdAt");
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_pkey" PRIMARY KEY ("id", "createdAt");
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");
-- Partial index, written by hand: it is not in schema.prisma
CREATE INDEX "Notification_unread_idx" ON "Notification"("userId") WHERE "readAt" IS NULL;

DO $$ BEGIN
    EXECUTE format('ALTER TABLE "Notification" ATTACH PARTITION "Notification_legacy" FOR VALUES FROM (MINVALUE) TO (%L)',
        (SELECT substring(pg_get_constraintdef(oid) FROM '''([^'']+)''') FROM pg_constraint WHERE conname = 'Notification_legacy_check'));
END $$;
ALTER TABLE "Notification_legacy" DROP CONSTRAINT "Notification_legacy_check";

-- Without it, INSERT fails when a month has no partition, for example because no worker runs.
CREATE TABLE "Notification_default" PARTITION OF "Notification" DEFAULT;

-- The worker calls this every night: creates this month and the next two, and drops the months older than 90 days.
CREATE FUNCTION notification_partitions(today TIMESTAMP DEFAULT NOW() AT TIME ZONE 'UTC') RETURNS void AS $$
DECLARE
    oldest TIMESTAMP := today - INTERVAL '90 days';
    month TIMESTAMP;
    part RECORD;
    part_name TEXT;
BEGIN
    PERFORM pg_advisory_xact_lock(hashtext('notification_partitions')); -- every worker has this job

    -- Continue after the last partition
    SELECT greatest(date_trunc('month', today), max(substring(pg_get_expr(c.relpartbound, c.oid) FROM 'TO \(''([^'']+)''\)')::timestamp))
    INTO month
    FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
    WHERE i.inhparent = '"Notification"'::regclass;

    WHILE month < date_trunc('month', today) + INTERVAL '3 months' LOOP
        part_name := 'Notification_' || to_char(month, 'YYYY_MM');

        -- Rows of this month may already be in the default partition, and ATTACH refuses that. Move them first.
        EXECUTE format('CREATE TABLE %I (LIKE "Notification" INCLUDING DEFAULTS)', part_name);
        EXECUTE format('WITH moved AS (DELETE FROM "Notification_default" WHERE "createdAt" >= %L AND "createdAt" < %L RETURNING *)
            INSERT INTO %I SELECT * FROM moved', month, month + INTERVAL '1 month', part_name);
        EXECUTE format('ALTER TABLE "Notification" ATTACH PARTITION %I FOR VALUES FROM (%L) TO (%L)', part_name, month, month + INTERVAL '1 month');

        month := month + INTERVAL '1 month';
    END LOOP;

    -- DROP TABLE frees the disk at once and leaves no dead rows, unlike DELETE
    FOR part IN
        SELECT c.relname FROM pg_inherits i JOIN pg_class c ON c.oid = i.inhrelid
        WHERE i.inhparent = '"Notification"'::regclass
            AND substring(pg_get_expr(c.relpartbound, c.oid) FROM 'TO \(''([^'']+)''\)')::timestamp <= oldest
    LOOP
        EXECUTE format('DROP TABLE %I', part.relname);
    END LOOP;

    -- These two hold more than one month
    DELETE FROM "Notification_default" WHERE "createdAt" < oldest;

    IF to_regclass('"Notification_legacy"') IS NOT NULL THEN
        DELETE FROM "Notification_legacy" WHERE "createdAt" < oldest;
    END IF;
END
$$ LANGUAGE plpgsql;

SELECT notification_partitions();
