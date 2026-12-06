-- Public registration on the legacy origin means a valid legacy account is not an admin grant.
CREATE TABLE admin_grants(user_id TEXT PRIMARY KEY);
-- The legacy schema has no reliable user-to-conversation ownership relation.
ALTER TABLE documents ADD COLUMN imported INTEGER NOT NULL DEFAULT 0 CHECK(imported IN (0,1));
