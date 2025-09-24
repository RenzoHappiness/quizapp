-- v2 schema: add audience, category, rename text -> question, extend difficulty
PRAGMA foreign_keys = OFF;

-- Add new columns
ALTER TABLE questions ADD COLUMN question TEXT;
UPDATE questions SET question = COALESCE(question, text);

ALTER TABLE questions ADD COLUMN audience TEXT NOT NULL DEFAULT 'adult';
ALTER TABLE questions ADD COLUMN category TEXT NOT NULL DEFAULT 'general';

-- Normalize difficulty names to 5-level scale if needed
UPDATE questions SET difficulty = 'very-easy' WHERE difficulty IN ('very_easy');
UPDATE questions SET difficulty = 'easy' WHERE difficulty IN ('easy');
UPDATE questions SET difficulty = 'medium' WHERE difficulty IN ('med','medium');
UPDATE questions SET difficulty = 'hard' WHERE difficulty IN ('hard');
UPDATE questions SET difficulty = 'very-hard' WHERE difficulty IN ('very_hard');

-- Backfill updated_at
UPDATE questions SET updated_at = COALESCE(updated_at, created_at);

-- Optional: drop old text column by recreating table (SQLite limitation)
-- Create new table without old text column
CREATE TABLE IF NOT EXISTS questions_v2 (
  id TEXT PRIMARY KEY,
  question TEXT NOT NULL,
  explanation TEXT DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'easy',
  locale TEXT NOT NULL DEFAULT 'de-DE',
  audience TEXT NOT NULL DEFAULT 'adult',
  category TEXT NOT NULL DEFAULT 'general',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

INSERT INTO questions_v2 (id, question, explanation, difficulty, locale, audience, category, created_at, updated_at)
SELECT id, COALESCE(question, text), explanation, difficulty, locale, audience, category, created_at, updated_at FROM questions;

DROP TABLE questions;
ALTER TABLE questions_v2 RENAME TO questions;

PRAGMA foreign_keys = ON;


