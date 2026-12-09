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
 * Liked videos queries execute a fixed number of SQL statements regardless of how many videos the user liked (no N+1).
 */
@SpringBootTest(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@ActiveProfiles("test")
@Transactional
class LikedVideosQueryCountTest {

    // user lookup + page select + count query (constant regardless of N liked videos)
    private static final long LIKED_PAGE_QUERIES_WITH_COUNT = 3;
    // user lookup + count + newest thumbnail query (constant regardless of N liked videos)
    private static final long LIKED_SUMMARY_QUERIES = 3;

    @Autowired
    PlaylistService playlistService;

    @Autowired
    EntityManager entityManager;

    @Autowired
    EntityManagerFactory entityManagerFactory;

    private Statistics statistics;

    @BeforeEach
    void setUp() {
        statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
    }

    @Test
    void likedVideosPageAndSummaryRunConstantQueriesRegardlessOfLikeCount() {
        User few = userWithLikes("few", 3);
        User many = userWithLikes("many", 15);

        assertThat(countLikedPageQueries(few)).isEqualTo(LIKED_PAGE_QUERIES_WITH_COUNT);
        assertThat(countLikedPageQueries(many)).isEqualTo(LIKED_PAGE_QUERIES_WITH_COUNT);

        assertThat(countSummaryQueries(few)).isEqualTo(LIKED_SUMMARY_QUERIES);
        assertThat(countSummaryQueries(many)).isEqualTo(LIKED_SUMMARY_QUERIES);
    }

    private long countLikedPageQueries(User liker) {
        entityManager.flush();
        entityManager.clear();
        statistics.clear();
        // Size 2 ensures both few (3) and many (15) trigger the page query + count query
        assertThat(playlistService.getLikedVideos(liker.getUsername(), 0, 2).content()).hasSize(2);
        return statistics.getPrepareStatementCount();
    }

    private long countSummaryQueries(User liker) {
        entityManager.flush();
        entityManager.clear();
        statistics.clear();
        assertThat(playlistService.getLikedVideosSummary(liker.getUsername()).videoCount()).isPositive();
        return statistics.getPrepareStatementCount();
    }

    private User userWithLikes(String prefix, int count) {
        User liker = persist(new User("lvq_" + prefix, "lvq_" + prefix + "@example.com", "pass"));
        for (int i = 0; i < count; i++) {
            User uploader = persist(new User("lvq_up_" + prefix + "_" + i, "lvq_up_" + prefix + "_" + i + "@example.com", "pass"));
            Video video = persist(new Video("Video " + prefix + " " + i, "Desc", prefix + i + ".mp4",
                    prefix + i + ".webp", 10.0, 1280, 720, uploader));
            VideoLike like = new VideoLike(video, liker);
            like.setCreatedAt(Instant.parse("2026-11-01T10:00:00Z").plusSeconds(i));
            persist(like);
        }
        return liker;
    }

    private <T> T persist(T entity) {
        entityManager.persist(entity);
        return entity;
    }
}
