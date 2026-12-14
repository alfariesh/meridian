-- Meridian: rooms, the signals people send into them, and cached recaps.

CREATE TABLE rooms (
  code              TEXT PRIMARY KEY,
  org               TEXT NOT NULL,
  year              INT NOT NULL,
  -- [{ "id": "d1", "name": "Roastery" }, ...] in the order the host listed them.
  divisions         JSONB NOT NULL,
  -- SHA-256 of the host key. The key itself is only ever held by the host's browser.
  host_key_hash     TEXT NOT NULL,
  is_demo           BOOLEAN NOT NULL DEFAULT FALSE,
  -- Last seq handed out. Incremented atomically when a signal is inserted.
  signal_seq        INT NOT NULL DEFAULT 0,
  -- Bumped when a signal is hidden so open screens know to reload.
  rev               INT NOT NULL DEFAULT 0,
  -- The recap this room last showed, and when it was last requested.
  recap_fingerprint TEXT,
  recap_at          TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX rooms_demo_created_idx ON rooms (created_at) WHERE is_demo;

CREATE TABLE signals (
  room_code  TEXT NOT NULL REFERENCES rooms (code) ON DELETE CASCADE,
  seq        INT NOT NULL,
  from_div   TEXT NOT NULL,
  to_div     TEXT NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('kudos', 'friction', 'promise')),
  message    TEXT NOT NULL,
  author     TEXT,
  hidden     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (room_code, seq),
  CHECK (from_div <> to_div)
);

-- A recap is keyed by a fingerprint of exactly what it describes (organization,
-- divisions, and every visible signal), so identical rooms share one recap and
-- a model is never asked the same question twice.
CREATE TABLE recaps (
  fingerprint  TEXT PRIMARY KEY,
  source       TEXT NOT NULL CHECK (source IN ('ai', 'computed')),
  model        TEXT,
  signal_count INT NOT NULL,
  content      JSONB NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX recaps_ai_created_idx ON recaps (created_at) WHERE source = 'ai';
