-- Fills the old rows, 1000 at a time, with a COMMIT after each batch, so no row stays locked for long.
-- COMMIT works only because this file is a single statement: Prisma then opens no transaction around it.
DO $$
DECLARE
    -- The old rows were written in the time zone the database gives to a new connection.
    zone TEXT := (SELECT reset_val FROM pg_settings WHERE name = 'TimeZone');
    last_id TEXT := '';
    next_id TEXT;
BEGIN
    LOOP
        SELECT max(id) INTO next_id
        FROM (SELECT id FROM "Application" WHERE id > last_id ORDER BY id LIMIT 1000) batch;

        IF next_id IS NULL THEN
            EXIT WHEN NOT EXISTS (SELECT 1 FROM "Application" WHERE "appliedAt" IS NULL);

            -- Some rows were locked by the app. Go through the table again.
            last_id := '';
            PERFORM pg_sleep(0.1);
            CONTINUE;
        END IF;

        -- SKIP LOCKED: never wait for the app, so never deadlock with it.
        UPDATE "Application" a
        SET "appliedAt" = a."createdAt" AT TIME ZONE zone
        FROM (
            SELECT id FROM "Application"
            WHERE id > last_id AND id <= next_id AND "appliedAt" IS NULL
            FOR UPDATE SKIP LOCKED
        ) batch
        WHERE a.id = batch.id;

        COMMIT;

        last_id := next_id;
    END LOOP;
END
$$;
