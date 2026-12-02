package com.tecnocampus.LS2.protube_back.repository;

import com.tecnocampus.LS2.protube_back.domain.Playlist;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface PlaylistRepository extends JpaRepository<Playlist, Long> {

    List<Playlist> findByOwnerIdOrderByCreatedAtAscIdAsc(Long ownerId);

    Optional<Playlist> findByOwnerIdAndName(Long ownerId, String name);

    /** Whether the owner has a playlist whose name equals {@code nameKey} ignoring case (see Playlist.keyOf). */
    boolean existsByOwnerIdAndNameKey(Long ownerId, String nameKey);

    /**
     * Creates the playlist unless the owner already has one with that name. Concurrent first requests both reach
     * this insert; the loser does nothing instead of failing (a failed INSERT would abort the PostgreSQL
     * transaction). {@code ON CONFLICT DO NOTHING} works on PostgreSQL and on H2 in PostgreSQL mode.
     *
     * @return 1 if the playlist was created, 0 if it already existed
     */
    @Modifying
    @Query(value = """
            INSERT INTO playlists (owner_id, name, name_key, created_at)
            VALUES (:ownerId, :name, :nameKey, :createdAt)
            ON CONFLICT DO NOTHING
            """, nativeQuery = true)
    int insertIfAbsent(@Param("ownerId") Long ownerId, @Param("name") String name,
                       @Param("nameKey") String nameKey, @Param("createdAt") Instant createdAt);
}
