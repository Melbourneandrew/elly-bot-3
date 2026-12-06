-- Each original Mongo document is retained in canonical Extended JSON, including its ID.
CREATE TABLE documents(collection TEXT NOT NULL, id TEXT NOT NULL, doc TEXT NOT NULL CHECK(json_valid(doc)), revision INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(collection,id));
CREATE UNIQUE INDEX user_name ON documents(json_extract(doc,'$.username')) WHERE collection='users';
CREATE INDEX profile_name ON documents(json_extract(doc,'$.profileName')) WHERE collection='knowledgeprofiles';
CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE budget(day TEXT PRIMARY KEY,calls INTEGER NOT NULL);
