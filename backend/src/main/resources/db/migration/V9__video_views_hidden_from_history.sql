-- Clearing watch history hides the user's views instead of detaching them (user_id = NULL), so analytics keep
-- counting them as authenticated and the per-user view dedupe window still applies.
ALTER TABLE video_views ADD COLUMN hidden_from_history BOOLEAN DEFAULT FALSE NOT NULL;
