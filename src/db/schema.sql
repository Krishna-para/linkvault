-- LinkVault schema (PostgreSQL)

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS folders (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        VARCHAR(100) NOT NULL,
  is_public   BOOLEAN NOT NULL DEFAULT FALSE,
  slug        VARCHAR(32) UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, name)
);

CREATE TABLE IF NOT EXISTS links (
  id              SERIAL PRIMARY KEY,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  folder_id       INTEGER REFERENCES folders(id) ON DELETE SET NULL,
  url             TEXT NOT NULL,
  normalized_url  TEXT NOT NULL,
  title           TEXT,
  description     TEXT,
  favicon         TEXT,
  image           TEXT,
  notes           TEXT,
  is_favorite     BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived     BOOLEAN NOT NULL DEFAULT FALSE,
  status          VARCHAR(20) NOT NULL DEFAULT 'unknown', -- unknown | ok | broken
  last_checked_at TIMESTAMPTZ,
  click_count     INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  search_vector   TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(notes, '')), 'C') ||
    setweight(to_tsvector('simple', coalesce(url, '')), 'D')
  ) STORED,
  UNIQUE (user_id, normalized_url)
);

CREATE INDEX IF NOT EXISTS idx_links_user       ON links(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_links_folder     ON links(folder_id);
CREATE INDEX IF NOT EXISTS idx_links_search     ON links USING GIN (search_vector);

CREATE TABLE IF NOT EXISTS tags (
  id       SERIAL PRIMARY KEY,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name     VARCHAR(50) NOT NULL,
  UNIQUE (user_id, name)
);

CREATE TABLE IF NOT EXISTS link_tags (
  link_id  INTEGER NOT NULL REFERENCES links(id) ON DELETE CASCADE,
  tag_id   INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (link_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_link_tags_tag ON link_tags(tag_id);

-- ============================================================
-- v2: verification, phone login, roles, folder colors
-- Written with IF NOT EXISTS so it upgrades existing databases safely.
-- ============================================================
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(20) UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user';
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

DO $$ BEGIN
  ALTER TABLE users ADD CONSTRAINT users_email_or_phone CHECK (email IS NOT NULL OR phone IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- One-time codes (email verification, password reset, phone login)
CREATE TABLE IF NOT EXISTS otp_codes (
  id           SERIAL PRIMARY KEY,
  destination  VARCHAR(255) NOT NULL,          -- email address or E.164 phone number
  purpose      VARCHAR(30)  NOT NULL,          -- verify_email | reset_password | phone_login
  code_hash    TEXT NOT NULL,
  attempts     INTEGER NOT NULL DEFAULT 0,
  expires_at   TIMESTAMPTZ NOT NULL,
  consumed_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_otp_lookup ON otp_codes(destination, purpose, created_at DESC);

ALTER TABLE folders ADD COLUMN IF NOT EXISTS color VARCHAR(20) NOT NULL DEFAULT 'indigo';

-- ============================================================
-- v3: smart link types + To do / In progress / Done
-- ============================================================
ALTER TABLE links ADD COLUMN IF NOT EXISTS kind VARCHAR(20) NOT NULL DEFAULT 'website';
ALTER TABLE links ADD COLUMN IF NOT EXISTS meta JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE links ADD COLUMN IF NOT EXISTS progress VARCHAR(12) NOT NULL DEFAULT 'todo';
ALTER TABLE links ADD COLUMN IF NOT EXISTS done_at TIMESTAMPTZ;
-- NULL = not analysed yet; the background job fills in type facts for older links
ALTER TABLE links ADD COLUMN IF NOT EXISTS enriched_at TIMESTAMPTZ;

DO $$ BEGIN
  ALTER TABLE links ADD CONSTRAINT links_progress_check CHECK (progress IN ('todo', 'doing', 'done'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_links_user_kind ON links(user_id, kind);
CREATE INDEX IF NOT EXISTS idx_links_user_progress ON links(user_id, progress);
CREATE INDEX IF NOT EXISTS idx_links_enrich ON links(enriched_at) WHERE enriched_at IS NULL;

-- ============================================================
-- v4: folder emoji
-- ============================================================
ALTER TABLE folders ADD COLUMN IF NOT EXISTS emoji VARCHAR(16);

-- ============================================================
-- v5: Today page — Inbox, reminders, weekly goal
-- ============================================================
-- links shared from another app without a folder wait in the Inbox until sorted
ALTER TABLE links ADD COLUMN IF NOT EXISTS inbox BOOLEAN NOT NULL DEFAULT FALSE;
-- "Remind me later": hidden from Today until this time, then shown first
ALTER TABLE links ADD COLUMN IF NOT EXISTS remind_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS weekly_goal SMALLINT NOT NULL DEFAULT 5;

CREATE INDEX IF NOT EXISTS idx_links_inbox ON links(user_id) WHERE inbox;
CREATE INDEX IF NOT EXISTS idx_links_remind ON links(user_id, remind_at) WHERE remind_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_links_done_at ON links(user_id, done_at) WHERE done_at IS NOT NULL;

-- ============================================================
-- v6: AI summaries
-- ============================================================
ALTER TABLE links ADD COLUMN IF NOT EXISTS summary TEXT;

-- ============================================================
-- v7: Share and Explore
-- ============================================================
ALTER TABLE folders ADD COLUMN IF NOT EXISTS description VARCHAR(300);
-- public = anyone with the link can view; listed = also shown on the Explore page (opt-in)
ALTER TABLE folders ADD COLUMN IF NOT EXISTS is_listed BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE folders ADD COLUMN IF NOT EXISTS listed_at TIMESTAMPTZ;
ALTER TABLE folders ADD COLUMN IF NOT EXISTS view_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE folders ADD COLUMN IF NOT EXISTS copy_count INTEGER NOT NULL DEFAULT 0;
-- the public collection this folder was copied from (kept for credit, cleared if the original is deleted)
ALTER TABLE folders ADD COLUMN IF NOT EXISTS copied_from INTEGER REFERENCES folders(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_folders_explore ON folders(listed_at DESC) WHERE is_public AND is_listed;

-- ============================================================
-- v8: email verification goes live
-- ============================================================
-- One-off steps that must run only once go through this table
CREATE TABLE IF NOT EXISTS app_migrations (
  name   VARCHAR(100) PRIMARY KEY,
  ran_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Accounts made before email codes existed count as verified, so nobody gets locked out
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM app_migrations WHERE name = 'v8_verify_existing_users') THEN
    UPDATE users SET email_verified_at = COALESCE(email_verified_at, created_at) WHERE email IS NOT NULL;
    INSERT INTO app_migrations (name) VALUES ('v8_verify_existing_users');
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_users_created ON users(created_at DESC);

-- ============================================================
-- v9: "Try the demo" accounts (each visitor gets their own, deleted after 24 hours)
-- ============================================================
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_users_demo ON users(created_at) WHERE is_demo;
