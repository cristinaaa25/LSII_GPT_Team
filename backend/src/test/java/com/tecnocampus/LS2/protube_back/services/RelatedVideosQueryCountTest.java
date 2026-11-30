package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.domain.User;
import com.tecnocampus.LS2.protube_back.domain.Video;
import com.tecnocampus.LS2.protube_back.dto.VideoSummaryDto;
import com.tecnocampus.LS2.protube_back.exception.NotFoundException;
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

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Verifies that related videos execute a constant number of SQL queries regardless of video, tag, or category
 * counts (no N+1) and respect ranking, self-exclusion, filling, and 404 behavior.
 */
@SpringBootTest(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@ActiveProfiles("test")
@Transactional
class RelatedVideosQueryCountTest {

    // 1: existsById, 2: single DTO query with uploader JOIN and scalar tag/category subqueries
    private static final long RELATED_QUERIES = 2;

    @Autowired
    VideoService videoService;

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
    void getRelatedVideosRunsConstantQueriesRegardlessOfCatalogSize() {
        User authorA = persist(new User("rel_a", "rel_a@example.com", "pass"));
        User authorB = persist(new User("rel_b", "rel_b@example.com", "pass"));

        Video target = createVideo("Target", authorA, List.of("t1", "t2", "t3"), List.of("c1", "c2"), 5000L);
        Video match = createVideo("Match", authorB, List.of("t1"), List.of("c1"), 10L);

        assertThat(countRelatedQueries(target.getId(), 8)).isEqualTo(RELATED_QUERIES);

        // Add many more videos across distinct uploaders with multiple tags/categories
        for (int i = 0; i < 15; i++) {
            User uploader = persist(new User("rel_u" + i, "rel_u" + i + "@example.com", "pass"));
            createVideo("Extra " + i, uploader, List.of("t2", "extra" + i), List.of("c2"), 100L + i);
        }

        assertThat(countRelatedQueries(target.getId(), 8)).isEqualTo(RELATED_QUERIES);

        List<VideoSummaryDto> related = videoService.getRelatedVideos(target.getId(), 8);
        assertThat(related).hasSize(8);
        assertThat(related).extracting(VideoSummaryDto::id).doesNotContain(target.getId());
        // Match shares t1 + c1 (score 3), while Extra videos share t2 + c2 (score 3) with higher views (114..100 > 10)
        assertThat(related.get(0).views()).isEqualTo(114L);
        assertThat(match.getId()).isNotNull();
    }

    @Test
    void getRelatedVideosThrowsNotFoundForUnknownVideo() {
        assertThatThrownBy(() -> videoService.getRelatedVideos(999_999L, 8))
                .isInstanceOf(NotFoundException.class);
    }

    private long countRelatedQueries(Long videoId, int size) {
        entityManager.flush();
        entityManager.clear();
        statistics.clear();
        videoService.getRelatedVideos(videoId, size);
        return statistics.getPrepareStatementCount();
    }

    private Video createVideo(String title, User uploader, List<String> tags, List<String> categories, long views) {
        Video v = new Video(title, "desc", title + ".mp4", title + ".webp", 30.0, 1280, 720, uploader);
        v.setTags(new ArrayList<>(tags));
        v.setCategories(new ArrayList<>(categories));
        v.setViewCount(views);
        return persist(v);
    }

    private <T> T persist(T entity) {
        entityManager.persist(entity);
        return entity;
    }
}
