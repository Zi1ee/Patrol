CREATE TABLE player_account (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    username VARCHAR(24) NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    auth_revision INTEGER NOT NULL,
    avatar VARCHAR(20) NOT NULL,
    pilot_xp BIGINT NOT NULL CHECK (pilot_xp >= 0),
    coins INTEGER NOT NULL CHECK (coins >= 0),
    diamonds INTEGER NOT NULL CHECK (diamonds >= 0),
    parts INTEGER NOT NULL CHECK (parts >= 0),
    preferences VARCHAR(8192) NOT NULL,
    version BIGINT NOT NULL
);
