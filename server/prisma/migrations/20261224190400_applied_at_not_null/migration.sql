SET LOCAL lock_timeout = '5s';

-- Reads the whole table, but the app can read and write meanwhile.
-- It must not be in the file that adds the check: the strong lock from there would be held until the end.
ALTER TABLE "Application" VALIDATE CONSTRAINT "Application_appliedAt_check";

-- PostgreSQL trusts the valid check and does not read the table again.
ALTER TABLE "Application" ALTER COLUMN "appliedAt" SET NOT NULL;
ALTER TABLE "Application" DROP CONSTRAINT "Application_appliedAt_check";
