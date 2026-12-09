/**
 * @file LikedVideosIntegrationTest.java
 * @description End-to-end Spring Boot integration test suite verifying the derived "Liked videos"
 * system playlist over HTTP, Spring Security JWT authentication, and an H2 database, including
 * anonymous access rejection (401), like/unlike/delete cascade behavior, newest-first ordering
 * and pagination, per-user isolation, and reserved-name protection.
 */

package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.domain.Playlist;
import com.tecnocampus.LS2.protube_back.domain.User;
import com.tecnocampus.LS2.protube_back.domain.Video;
import com.tecnocampus.LS2.protube_back.repository.PlaylistRepository;
import com.tecnocampus.LS2.protube_back.repository.UserRepository;
import com.tecnocampus.LS2.protube_back.repository.VideoLikeRepository;
import com.tecnocampus.LS2.protube_back.repository.VideoRepository;
import com.tecnocampus.LS2.protube_back.security.JwtService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Class LikedVideosIntegrationTest
 *
 * Derived "Liked videos" system playlist end-to-end through HTTP + security + H2.
 */
@SpringBootTest(properties = "pro_tube.store.dir=target/test-store/")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class LikedVideosIntegrationTest {

    /** MockMvc client executing HTTP requests against the full Spring context. */
    @Autowired
    MockMvc mockMvc;

    /** Repository managing persisted test users. */
    @Autowired
    UserRepository userRepository;

    /** Repository managing persisted test videos. */
    @Autowired
    VideoRepository videoRepository;

    /** Repository verifying persisted video-like records. */
    @Autowired
    VideoLikeRepository videoLikeRepository;

    /** Repository managing custom playlists. */
    @Autowired
    PlaylistRepository playlistRepository;

    /** JdbcTemplate used to seed deterministic like timestamps in H2. */
    @Autowired
    JdbcTemplate jdbcTemplate;

    /** EntityManager used to flush and clear persistence state after cascade deletions. */
    @Autowired
    EntityManager entityManager;

    /** JWT token generator for authenticating test requests. */
    @Autowired
    JwtService jwtService;

    /** Primary test user Alice. */
    private User alice;

    /** Secondary test user Bob. */
    private User bob;

    /** Bearer JWT token issued for Alice. */
    private String aliceToken;

    /** Bearer JWT token issued for Bob. */
    private String bobToken;

    /** First test video fixture. */
    private Video video1;

    /** Second test video fixture. */
    private Video video2;

    /** Third test video fixture. */
    private Video video3;

    /**
     * Seeds users, videos, and JWT tokens before each integration test.
     */
    @BeforeEach
    void setUpTestData() {
        alice = userRepository.save(new User("lv_alice", "lv_alice@example.com", "pass"));
        bob = userRepository.save(new User("lv_bob", "lv_bob@example.com", "pass"));

        video1 = videoRepository.save(new Video("First liked", "Desc", "v1.mp4", "v1.webp", 10.0, 1920, 1080, alice));
        video2 = videoRepository.save(new Video("Second liked", "Desc", "v2.mp4", "v2.webp", 20.0, 1920, 1080, bob));
        video3 = videoRepository.save(new Video("Third liked", "Desc", "v3.mp4", "v3.webp", 30.0, 1920, 1080, alice));

        aliceToken = jwtService.generateToken(alice);
        bobToken = jwtService.generateToken(bob);
    }

    /**
     * Verifies that unauthenticated requests to liked-videos endpoints return HTTP 401.
     */
    @Test
    void anonymousRequestsReturn401() throws Exception {
        mockMvc.perform(get("/api/users/me/liked-videos")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/liked-videos/summary")).andExpect(status().isUnauthorized());
    }

    /**
     * Verifies that a user with no likes receives an empty page and a zero-count summary.
     */
    @Test
    void emptyListAndSummaryReturnZeroAndEmptyContent() throws Exception {
        mockMvc.perform(get("/api/users/me/liked-videos")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isEmpty())
                .andExpect(jsonPath("$.totalElements").value(0))
                .andExpect(jsonPath("$.last").value(true));

        mockMvc.perform(get("/api/users/me/liked-videos/summary")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoCount").value(0))
                .andExpect(jsonPath("$.thumbnail").isEmpty());
    }

    /**
     * Verifies that liking a video surfaces it in liked-videos and summary (without creating
     * a custom playlist named "Liked videos"), unliking removes it, and deleting the video
     * cascades removal from liked-videos.
     */
    @Test
    void likeAppearsUnlikeDisappearsAndCascadeOnDeleteRemovesLike() throws Exception {
        // Like video1 -> appears in liked-videos and summary, not in /api/users/me/playlists
        mockMvc.perform(put("/api/videos/" + video1.getId() + "/like")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.likedByMe").value(true));

        mockMvc.perform(get("/api/users/me/liked-videos")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].title", contains("First liked")))
                .andExpect(jsonPath("$.content[0].addedAt").isNotEmpty())
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(get("/api/users/me/liked-videos/summary")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoCount").value(1))
                .andExpect(jsonPath("$.thumbnail").value("v1.webp"));

        mockMvc.perform(get("/api/users/me/playlists")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].name", not(hasItem("Liked videos"))));

        // Unlike video1 -> disappears from liked-videos and like_count stays consistent
        mockMvc.perform(delete("/api/videos/" + video1.getId() + "/like")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.likedByMe").value(false))
                .andExpect(jsonPath("$.likeCount").value(0));

        mockMvc.perform(get("/api/users/me/liked-videos")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isEmpty())
                .andExpect(jsonPath("$.totalElements").value(0));

        // Like video1 again, then delete video1 -> cascade removes it from liked-videos
        mockMvc.perform(put("/api/videos/" + video1.getId() + "/like")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isOk());

        mockMvc.perform(delete("/api/videos/" + video1.getId())
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isNoContent());

        entityManager.flush();
        entityManager.clear();

        mockMvc.perform(get("/api/users/me/liked-videos")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isEmpty())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    /**
     * Verifies newest-like-first ordering (with tie-breaking on ID for equal timestamps),
     * pagination metadata, per-user isolation, summary thumbnail selection, and 400 validation
     * on invalid page or size parameters.
     */
    @Test
    void ordersNewestLikeFirstPaginatesAndIsolatesByUser() throws Exception {
        // Bob likes video2 -> must not appear in Alice's list
        mockMvc.perform(put("/api/videos/" + video2.getId() + "/like")
                        .header("Authorization", formatBearerHeader(bobToken)))
                .andExpect(status().isOk());

        // Alice likes video1, video2, video3 with deterministic timestamps (video2 & video3 share timestamp -> video3 id > video2 id)
        Instant earlierLikeTime = Instant.parse("2026-11-20T10:00:00Z");
        Instant laterLikeTime = Instant.parse("2026-11-22T10:00:00Z");

        jdbcTemplate.update(
                "INSERT INTO video_likes (user_id, video_id, created_at) VALUES (?, ?, ?)",
                alice.getId(),
                video1.getId(),
                Timestamp.from(earlierLikeTime)
        );
        jdbcTemplate.update(
                "INSERT INTO video_likes (user_id, video_id, created_at) VALUES (?, ?, ?)",
                alice.getId(),
                video2.getId(),
                Timestamp.from(laterLikeTime)
        );
        jdbcTemplate.update(
                "INSERT INTO video_likes (user_id, video_id, created_at) VALUES (?, ?, ?)",
                alice.getId(),
                video3.getId(),
                Timestamp.from(laterLikeTime)
        );

        // Page 0 (size=2): video3, video2
        mockMvc.perform(get("/api/users/me/liked-videos")
                        .param("page", "0")
                        .param("size", "2")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].title", contains("Third liked", "Second liked")))
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.last").value(false));

        // Page 1 (size=2): video1
        mockMvc.perform(get("/api/users/me/liked-videos")
                        .param("page", "1")
                        .param("size", "2")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].title", contains("First liked")))
                .andExpect(jsonPath("$.last").value(true));

        // Summary reflects only Alice's 3 likes and newest thumbnail
        mockMvc.perform(get("/api/users/me/liked-videos/summary")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoCount").value(3))
                .andExpect(jsonPath("$.thumbnail").value("v3.webp"));

        // Bob only sees his own 1 like
        mockMvc.perform(get("/api/users/me/liked-videos")
                        .header("Authorization", formatBearerHeader(bobToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].title", contains("Second liked")))
                .andExpect(jsonPath("$.totalElements").value(1));

        // Invalid pagination parameters -> 400
        mockMvc.perform(get("/api/users/me/liked-videos")
                        .param("page", "-1")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/users/me/liked-videos")
                        .param("size", "0")
                        .header("Authorization", formatBearerHeader(aliceToken)))
                .andExpect(status().isBadRequest());
    }

    /**
     * Verifies that "Liked videos" (case-insensitively and trimmed) cannot be used as a custom
     * playlist name when creating or renaming playlists.
     */
    @Test
    void likedVideosNameIsReservedOnCreateAndRename() throws Exception {
        mockMvc.perform(post("/api/users/me/playlists")
                        .header("Authorization", formatBearerHeader(aliceToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"  liked videos  \"}"))
                .andExpect(status().isBadRequest());

        Playlist customPlaylist = playlistRepository.saveAndFlush(new Playlist(alice, "Weekend"));

        mockMvc.perform(put("/api/playlists/" + customPlaylist.getId())
                        .header("Authorization", formatBearerHeader(aliceToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"LIKED VIDEOS\"}"))
                .andExpect(status().isBadRequest());

        assertThat(videoLikeRepository.countByUserId(alice.getId())).isZero();
    }

    /**
     * Formats a raw JWT token into an HTTP Bearer authorization header value.
     */
    private static String formatBearerHeader(String token) {
        return "Bearer " + token;
    }
}