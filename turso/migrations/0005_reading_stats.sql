-- Reading statistics pulled from KOReader on the Kobo («Sincronizza ora»): one row per user, id 'kobo'
-- (packages/library/src/node/kobo/reading-stats.ts). Time and pages per book and per day.
CREATE TABLE IF NOT EXISTS reading_stats (user_id TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL, PRIMARY KEY (user_id, id));
