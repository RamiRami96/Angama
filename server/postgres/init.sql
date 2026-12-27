-- Docker runs this once, when the volume is new. In another database run it by hand as a superuser.
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
