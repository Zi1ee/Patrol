ALTER TABLE player_account ADD COLUMN hangar VARCHAR(8192) NOT NULL DEFAULT '{}';
ALTER TABLE campaign_attempt ADD COLUMN loadout VARCHAR(8192) NOT NULL DEFAULT '{}';
CREATE TABLE economy_receipt (
    id VARCHAR(73) NOT NULL PRIMARY KEY,
    player_id VARCHAR(36) NOT NULL REFERENCES player_account(id),
    command VARCHAR(160) NOT NULL,
    coin_delta INTEGER NOT NULL,
    diamond_delta INTEGER NOT NULL,
    part_delta INTEGER NOT NULL,
    created_at TIMESTAMP(6) NOT NULL
);
