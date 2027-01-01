CREATE TABLE IF NOT EXISTS ai_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  fixture TEXT NOT NULL,
  profile TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  checks_version TEXT NOT NULL,
  complete INTEGER NOT NULL CHECK(complete IN (0,1)),
  passed INTEGER NOT NULL CHECK(passed IN (0,1)),
  retries INTEGER NOT NULL CHECK(retries >= 0),
  blocked INTEGER NOT NULL CHECK(blocked >= 0),
  latency_ms INTEGER NOT NULL CHECK(latency_ms >= 0),
  cost_micro_usd INTEGER CHECK(cost_micro_usd >= 0),
  failed_checks TEXT NOT NULL
);
