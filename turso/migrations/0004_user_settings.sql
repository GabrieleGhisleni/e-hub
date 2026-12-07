-- Personal settings that belong with the user (not secrets: the keys stay in the API's settings file).
-- One row per setting: id 'reader' = the e-reader (Kobo or Kindle) and the Kindle's address (packages/library/src/node/kindle/reader.ts).
CREATE TABLE IF NOT EXISTS user_settings (user_id TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL, PRIMARY KEY (user_id, id));
