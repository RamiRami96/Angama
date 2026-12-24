-- Every outbox row is updated once and later deleted, so each one leaves two dead rows.
-- By default autovacuum waits until 20% of the table is dead. Here it starts at 1000 rows + 1%.
ALTER TABLE "Outbox" SET (autovacuum_vacuum_scale_factor = 0.01, autovacuum_vacuum_threshold = 1000);
