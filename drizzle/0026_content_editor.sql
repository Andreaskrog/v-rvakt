CREATE TABLE IF NOT EXISTS site_content_versions (
  id INTEGER PRIMARY KEY CHECK (id > 0),
  content TEXT NOT NULL CHECK (length(content) <= 1800),
  published_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS site_editor_ai_quota (
  day INTEGER PRIMARY KEY,
  count INTEGER NOT NULL,
  last_call INTEGER NOT NULL
);
