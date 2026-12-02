-- Playlist names are unique per owner ignoring case ("Favorites" and "favorites" cannot coexist).
-- name_key holds the lower-case name (kept in sync by the application). A UNIQUE constraint on it is portable;
-- an index on LOWER(name) is not supported by H2.
ALTER TABLE playlists ADD COLUMN name_key VARCHAR(130);

UPDATE playlists SET name_key = LOWER(name);

-- Existing lists that already clash ignoring case keep their names; all but the oldest get a distinct key
UPDATE playlists SET name_key = LOWER(name) || '#' || CAST(id AS VARCHAR(20))
WHERE EXISTS (
    SELECT 1 FROM playlists older
    WHERE older.owner_id = playlists.owner_id
      AND LOWER(older.name) = LOWER(playlists.name)
      AND older.id < playlists.id
);

ALTER TABLE playlists ALTER COLUMN name_key SET NOT NULL;
ALTER TABLE playlists ADD CONSTRAINT uq_playlists_owner_name_key UNIQUE (owner_id, name_key);
