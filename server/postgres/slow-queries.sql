-- The queries that cost the most time in total. A fast query that runs very often can be above a slow one.
-- Start from zero: SELECT pg_stat_statements_reset();
SELECT calls,
    round(total_exec_time::numeric) AS total_ms,
    round(mean_exec_time::numeric, 2) AS mean_ms,
    round(max_exec_time::numeric) AS max_ms,
    round((100 * total_exec_time / sum(total_exec_time) OVER ())::numeric, 1) AS percent,
    (shared_blks_hit + shared_blks_read) / calls AS pages_per_call,
    left(regexp_replace(query, '\s+', ' ', 'g'), 100) AS query
FROM pg_stat_statements
WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
ORDER BY total_exec_time DESC
LIMIT 15;
