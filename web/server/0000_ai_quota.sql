CREATE TABLE IF NOT EXISTS ai_quota (
  month TEXT PRIMARY KEY NOT NULL,
  day TEXT NOT NULL,
  day_runs INTEGER NOT NULL CHECK(day_runs >= 0),
  runs INTEGER NOT NULL CHECK(runs >= 0),
  reserved_micro_usd INTEGER NOT NULL CHECK(reserved_micro_usd >= 0)
);
