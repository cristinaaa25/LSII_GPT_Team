/**
 * @file LikedVideosQueryCountTest.java
 * @description Spring Boot integration test verifying that liked-videos pagination and summary
 * queries execute a constant number of SQL statements regardless of how many videos a user has liked,
 * preventing N+1 query regressions.
 */

package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.domain.User;
import com.tecnocampus.LS2.protube_back.domain.Video;
import com.tecnocampus.LS2.protube_back.domain.VideoLike;
import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Class LikedVideosQueryCountTest
 *
 * Liked videos queries execute a fixed number of SQL statements regardless of how many videos the user liked (no N+1).
 */
@SpringBootTest(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@ActiveProfiles("test")
@Transactional
class LikedVideosQueryCountTest {

    /** Expected prepared SQL statement count for liked videos page query: user lookup + page select + count query. */
    private static final long LIKED_PAGE_QUERIES_WITH_COUNT = 3;

    /** Expected prepared SQL statement count for liked videos summary: user lookup + count + newest thumbnail query. */
    private static final long LIKED_SUMMARY_QUERIES = 3;

    /** Service under test providing liked videos endpoints/methods. */
    @Autowired
    PlaylistService playlistService;

    /** Persistence entity manager used to flush and clear the first-level cache between measurements. */
    @Autowired
    EntityManager entityManager;

    /** Entity manager factory used to unwrap the Hibernate {@link SessionFactory}. */
    @Autowired
    EntityManagerFactory entityManagerFactory;

    /** Hibernate statistics collector tracking prepared SQL statements. */
    private Statistics statistics;

    /**
     * Initializes Hibernate statistics tracking before each test method.
     */
    @BeforeEach
    void setUpStatistics() {
        SessionFactory sessionFactory = entityManagerFactory.unwrap(SessionFactory.class);
        statistics = sessionFactory.getStatistics();
    }

    /**
     * Verifies that both {@code getLikedVideos} and {@code getLikedVideosSummary} issue a fixed
     * number of SQL statements for users with few likes (3) and many likes (15).
     */
    @Test
    void likedVideosPageAndSummaryRunConstantQueriesRegardlessOfLikeCount() {
        User userWithFewLikes = createUserWithLikes("few", 3);
        User userWithManyLikes = createUserWithLikes("many", 15);

        long fewPageQueries = countLikedPageQueries(userWithFewLikes);
        long manyPageQueries = countLikedPageQueries(userWithManyLikes);
        assertThat(fewPageQueries).isEqualTo(LIKED_PAGE_QUERIES_WITH_COUNT);
        assertThat(manyPageQueries).isEqualTo(LIKED_PAGE_QUERIES_WITH_COUNT);

        long fewSummaryQueries = countSummaryQueries(userWithFewLikes);
        long manySummaryQueries = countSummaryQueries(userWithManyLikes);
        assertThat(fewSummaryQueries).isEqualTo(LIKED_SUMMARY_QUERIES);
        assertThat(manySummaryQueries).isEqualTo(LIKED_SUMMARY_QUERIES);
    }

    /**
     * Flushes/clears persistence context, resets Hibernate statistics, invokes {@code getLikedVideos},
     * and returns the number of prepared SQL statements executed.
     */
    private long countLikedPageQueries(User liker) {
        entityManager.flush();
        entityManager.clear();
        statistics.clear();

        // Size 2 ensures both few (3) and many (15) trigger the page query + count query
        var pageResult = playlistService.getLikedVideos(liker.getUsername(), 0, 2);
        assertThat(pageResult.content()).hasSize(2);

        return statistics.getPrepareStatementCount();
    }

    /**
     * Flushes/clears persistence context, resets Hibernate statistics, invokes {@code getLikedVideosSummary},
     * and returns the number of prepared SQL statements executed.
     */
    private long countSummaryQueries(User liker) {
        entityManager.flush();
        entityManager.clear();
        statistics.clear();

        var summaryResult = playlistService.getLikedVideosSummary(liker.getUsername());
        assertThat(summaryResult.videoCount()).isPositive();

        return statistics.getPrepareStatementCount();
    }

    /**
     * Persists a liker user along with {@code count} distinct uploaders, videos, and {@link VideoLike} records.
     */
    private User createUserWithLikes(String prefix, int count) {
        User liker = persistEntity(new User(
                "lvq_" + prefix,
                "lvq_" + prefix + "@example.com",
                "pass"
        ));

        Instant baseTimestamp = Instant.parse("2026-11-01T10:00:00Z");

        for (int index = 0; index < count; index++) {
            User uploader = persistEntity(new User(
                    "lvq_up_" + prefix + "_" + index,
                    "lvq_up_" + prefix + "_" + index + "@example.com",
                    "pass"
            ));

            Video video = persistEntity(new Video(
                    "Video " + prefix + " " + index,
                    "Desc",
                    prefix + index + ".mp4",
                    prefix + index + ".webp",
                    10.0,
                    1280,
                    720,
                    uploader
            ));

            VideoLike like = new VideoLike(video, liker);
            like.setCreatedAt(baseTimestamp.plusSeconds(index));
            persistEntity(like);
        }

        return liker;
    }

    /**
     * Persists and returns the given JPA entity instance.
     */
    private <T> T persistEntity(T entity) {
        entityManager.persist(entity);
        return entity;
    }
}