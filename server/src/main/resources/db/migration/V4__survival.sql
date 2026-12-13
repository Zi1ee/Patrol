ALTER TABLE campaign_attempt ADD COLUMN insured BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE campaign_attempt ADD COLUMN cargo VARCHAR(8192) NOT NULL DEFAULT '{}';
CREATE INDEX flight_mode_activity ON campaign_attempt(player_id, level_number, created_at);
