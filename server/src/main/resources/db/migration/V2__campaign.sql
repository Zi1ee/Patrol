CREATE TABLE campaign_attempt (
    id VARCHAR(36) NOT NULL PRIMARY KEY,
    player_id VARCHAR(36) NOT NULL REFERENCES player_account(id),
    level_number INTEGER NOT NULL,
    seed INTEGER NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    settled_at TIMESTAMP(6),
    stars INTEGER,
    kills INTEGER,
    ticks INTEGER,
    shots INTEGER,
    damage INTEGER,
    taken INTEGER,
    gold_award INTEGER,
    diamond_award INTEGER,
    xp_award INTEGER
);
CREATE INDEX campaign_player_activity ON campaign_attempt(player_id, created_at);

CREATE TABLE campaign_progress (
    id VARCHAR(48) NOT NULL PRIMARY KEY,
    player_id VARCHAR(36) NOT NULL REFERENCES player_account(id),
    level_number INTEGER NOT NULL,
    stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 3),
    UNIQUE (player_id, level_number)
);
