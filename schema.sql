CREATE TABLE IF NOT EXISTS horary_cases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question TEXT NOT NULL CHECK (length(trim(question)) > 0),
  horary_number INTEGER NOT NULL CHECK (
    typeof(horary_number) = 'integer' AND horary_number BETWEEN 1 AND 249
  ),
  asked_at_utc TEXT NOT NULL,
  timezone TEXT NOT NULL CHECK (length(trim(timezone)) > 0),
  lat REAL NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng REAL NOT NULL CHECK (lng BETWEEN -180 AND 180),
  ayanamsa_mode TEXT NOT NULL CHECK (ayanamsa_mode IN ('KP-New', 'legacy-KP')),
  visitor_key TEXT NOT NULL CHECK (length(visitor_key) = 64),
  created_at TEXT NOT NULL,
  UNIQUE (visitor_key, horary_number)
);

CREATE TABLE IF NOT EXISTS request_rate_limits (
  visitor_key TEXT PRIMARY KEY CHECK (length(visitor_key) = 64),
  window_start INTEGER NOT NULL,
  request_count INTEGER NOT NULL CHECK (request_count > 0)
);
