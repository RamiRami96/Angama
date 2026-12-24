-- "Application"."createdAt" is TIMESTAMP and holds the local time of the database session.
-- "appliedAt" TIMESTAMPTZ replaces it, in steps that never block reads or writes for long.

-- Do not queue behind a long transaction: everybody else would wait behind us.
SET LOCAL lock_timeout = '5s';

-- Two statements on purpose. ADD COLUMN with a default would give the old rows the time of this migration.
ALTER TABLE "Application" ADD COLUMN "appliedAt" TIMESTAMPTZ(3);
ALTER TABLE "Application" ALTER COLUMN "appliedAt" SET DEFAULT CURRENT_TIMESTAMP;
