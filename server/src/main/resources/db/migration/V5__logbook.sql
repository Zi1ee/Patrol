ALTER TABLE campaign_attempt ADD COLUMN build_hash VARCHAR(64);
CREATE TABLE pilot_log (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    player_id VARCHAR(36) NOT NULL REFERENCES player_account(id),
    metrics VARCHAR(4096) NOT NULL,
    unlocked VARCHAR(4096) NOT NULL,
    claimed VARCHAR(4096) NOT NULL
);
