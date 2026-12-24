-- The last step: nothing reads "createdAt" any more. Dropping it also drops its index.
-- Servers that still run the old code break here, so in production this belongs to a later deploy.
SET LOCAL lock_timeout = '5s';

ALTER TABLE "Application" DROP COLUMN "createdAt";
