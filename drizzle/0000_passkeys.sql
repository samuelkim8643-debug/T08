CREATE TABLE owners (uid TEXT PRIMARY KEY, notes TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE credentials (id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES owners(uid), pub TEXT NOT NULL, counter INTEGER NOT NULL, label TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX key_owner ON credentials(uid);
--> statement-breakpoint
CREATE TABLE sessions (hash TEXT PRIMARY KEY, uid TEXT NOT NULL, kid TEXT NOT NULL REFERENCES credentials(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE flows (hash TEXT PRIMARY KEY, purpose TEXT NOT NULL, uid TEXT, challenge TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL, bound TEXT, label TEXT);
