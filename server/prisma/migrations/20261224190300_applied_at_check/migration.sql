SET LOCAL lock_timeout = '5s';

-- NOT VALID: checks new rows only, so the strong lock is held for a moment.
ALTER TABLE "Application" ADD CONSTRAINT "Application_appliedAt_check" CHECK ("appliedAt" IS NOT NULL) NOT VALID;
