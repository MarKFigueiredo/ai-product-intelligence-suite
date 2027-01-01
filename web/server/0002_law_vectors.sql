CREATE TABLE IF NOT EXISTS law_vectors (
  passage_id TEXT NOT NULL,
  version TEXT NOT NULL,
  vector TEXT NOT NULL,
  PRIMARY KEY (passage_id, version)
);
