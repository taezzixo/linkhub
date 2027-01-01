-- 링크허브 사이트 랭킹 아레나 D1 스키마 (linkhub-db)

CREATE TABLE IF NOT EXISTS arena_submissions (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  normalized_url TEXT NOT NULL UNIQUE,
  domain TEXT NOT NULL,
  root_domain TEXT NOT NULL,
  category TEXT NOT NULL,
  summary TEXT NOT NULL,
  maker_name TEXT NOT NULL,
  maker_note TEXT DEFAULT '',
  is_owner INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'approved', -- approved | flagged | banned
  ban_reason TEXT DEFAULT '',
  report_count INTEGER NOT NULL DEFAULT 0,
  upvote_count INTEGER NOT NULL DEFAULT 0,
  comment_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_arena_sub_status_created
  ON arena_submissions(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_arena_sub_root_domain
  ON arena_submissions(root_domain);

CREATE TABLE IF NOT EXISTS arena_votes (
  submission_id TEXT NOT NULL,
  voter_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (submission_id, voter_hash)
);

CREATE INDEX IF NOT EXISTS idx_arena_votes_created
  ON arena_votes(created_at DESC);

CREATE TABLE IF NOT EXISTS arena_comments (
  id TEXT PRIMARY KEY,
  submission_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved', -- approved | hidden
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_arena_comments_sub
  ON arena_comments(submission_id, created_at DESC);

CREATE TABLE IF NOT EXISTS arena_reports (
  submission_id TEXT NOT NULL,
  reporter_hash TEXT NOT NULL,
  reason TEXT NOT NULL,
  detail TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  PRIMARY KEY (submission_id, reporter_hash)
);

CREATE TABLE IF NOT EXISTS arena_banned_domains (
  root_domain TEXT PRIMARY KEY,
  reason TEXT NOT NULL,
  banned_at TEXT NOT NULL
);
