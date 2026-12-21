-- PostgreSQL schema. Applied at startup and safe to run again.
-- `project` holds the organisation ID from config/organisations.json. Each organisation has one project.
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY, -- SHA-256 of the cookie value
  account TEXT NOT NULL,
  expires TIMESTAMPTZ NOT NULL);
CREATE TABLE IF NOT EXISTS failed_logins(
  account TEXT NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS versions(
  project TEXT NOT NULL,
  number INTEGER NOT NULL,
  content TEXT NOT NULL,
  uploader TEXT NOT NULL,
  uploaded TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(project,number));
CREATE TABLE IF NOT EXISTS comparisons(
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project TEXT NOT NULL,
  previous INTEGER NOT NULL,
  revised INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','complete')),
  source TEXT NOT NULL,
  UNIQUE(project,previous,revised),
  CHECK(previous < revised),
  FOREIGN KEY(project,previous) REFERENCES versions(project,number),
  FOREIGN KEY(project,revised) REFERENCES versions(project,number));
CREATE TABLE IF NOT EXISTS changes(
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  comparison INTEGER NOT NULL REFERENCES comparisons(id),
  details JSONB NOT NULL);
CREATE INDEX IF NOT EXISTS changes_comparison ON changes(comparison);
-- One row per change, so a change can be decided only once.
CREATE TABLE IF NOT EXISTS decisions(
  change INTEGER PRIMARY KEY REFERENCES changes(id),
  status TEXT NOT NULL CHECK(status IN ('approved','rejected')),
  comment TEXT NOT NULL,
  reviewer TEXT NOT NULL,
  decided TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS alerts(
  change INTEGER NOT NULL REFERENCES decisions(change),
  department TEXT NOT NULL,
  PRIMARY KEY(change,department));
CREATE TABLE IF NOT EXISTS ai_calls(
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project TEXT NOT NULL,
  account TEXT NOT NULL,
  started TIMESTAMPTZ NOT NULL DEFAULT now(),
  model TEXT NOT NULL,
  outcome TEXT NOT NULL DEFAULT 'started',
  milliseconds INTEGER,
  input_tokens INTEGER,
  output_tokens INTEGER);
CREATE INDEX IF NOT EXISTS ai_calls_recent ON ai_calls(project,started);
