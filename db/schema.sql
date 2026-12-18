-- The API creates this table on first use, so you do not have to run it.
-- It is here for reference, and for running by hand if you prefer.
CREATE TABLE IF NOT EXISTS leads (
  id         text PRIMARY KEY,
  company    text NOT NULL DEFAULT '',
  person     text NOT NULL DEFAULT '',
  role       text NOT NULL DEFAULT '',
  status     text NOT NULL DEFAULT 'leads',   -- leads | waiting | scheduled | interviewing | closed
  source     text NOT NULL DEFAULT '',
  next       text NOT NULL DEFAULT '',
  at         text NOT NULL DEFAULT '',        -- local date and time, YYYY-MM-DDTHH:MM, or empty
  when_text  text NOT NULL DEFAULT '',        -- a free-text timing note
  notes      text NOT NULL DEFAULT '',
  pos        integer NOT NULL DEFAULT 0,      -- order on the board, low first
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS leads_status_pos ON leads (status, pos);

-- Board-wide settings, such as the title. The API creates this too.
CREATE TABLE IF NOT EXISTS settings (
  key        text PRIMARY KEY,
  value      text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
