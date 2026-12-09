package com.tecnocampus.LS2.protube_back.repository;

import com.tecnocampus.LS2.protube_back.domain.VideoLike;
import com.tecnocampus.LS2.protube_back.domain.VideoLikeId;
import com.tecnocampus.LS2.protube_back.dto.PlaylistVideoDto;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface VideoLikeRepository extends JpaRepository<VideoLike, VideoLikeId> {
    Optional<VideoLike> findByVideoIdAndUserId(Long videoId, Long userId);
    boolean existsByVideoIdAndUserId(Long videoId, Long userId);
    long countByVideoId(Long videoId);
    long countByUserId(Long userId);

    /**
     * Bulk delete that returns the number of removed rows, so a concurrent duplicate unlike removes 0 rows and
     * the caller only decrements the counter once.
     */
    @Modifying(flushAutomatically = true)
    @Query("DELETE FROM VideoLike l WHERE l.video.id = :videoId AND l.user.id = :userId")
    int deleteByVideoIdAndUserId(@Param("videoId") Long videoId, @Param("userId") Long userId);

    /**
     * Paginated liked videos for {@code userId}, newest like first, projecting directly into
     * {@link PlaylistVideoDto} to avoid N+1 selects.
     */
    @Query(value = """
            SELECT new com.tecnocampus.LS2.protube_back.dto.PlaylistVideoDto(
                v.id, v.title, u.username, v.duration, v.viewCount, v.thumbnailUrl, vl.createdAt
            )
            FROM VideoLike vl
            JOIN vl.video v
            JOIN v.uploader u
            WHERE vl.user.id = :userId
            ORDER BY vl.createdAt DESC, v.id DESC
            """,
            countQuery = """
            SELECT COUNT(vl)
            FROM VideoLike vl
            WHERE vl.user.id = :userId
            """)
    Page<PlaylistVideoDto> findLikedVideosByUserId(@Param("userId") Long userId, Pageable pageable);

    @Query("""
            SELECT v.thumbnailUrl
            FROM VideoLike vl
            JOIN vl.video v
            WHERE vl.user.id = :userId
            ORDER BY vl.createdAt DESC, v.id DESC
            """)
    List<String> findLatestLikedThumbnailsByUserId(@Param("userId") Long userId, Pageable pageable);
}
