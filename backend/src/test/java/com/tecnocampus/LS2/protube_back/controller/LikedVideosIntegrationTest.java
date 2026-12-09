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

/** Derived "Liked videos" system playlist end-to-end through HTTP + security + H2. */
@SpringBootTest(properties = "pro_tube.store.dir=target/test-store/")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class LikedVideosIntegrationTest {

    @Autowired
    MockMvc mockMvc;

    @Autowired
    UserRepository userRepository;

    @Autowired
    VideoRepository videoRepository;

    @Autowired
    VideoLikeRepository videoLikeRepository;

    @Autowired
    PlaylistRepository playlistRepository;

    @Autowired
    JdbcTemplate jdbcTemplate;

    @Autowired
    EntityManager entityManager;

    @Autowired
    JwtService jwtService;

    private User alice;
    private User bob;
    private String aliceToken;
    private String bobToken;
    private Video video1;
    private Video video2;
    private Video video3;

    @BeforeEach
    void setUp() {
        alice = userRepository.save(new User("lv_alice", "lv_alice@example.com", "pass"));
        bob = userRepository.save(new User("lv_bob", "lv_bob@example.com", "pass"));
        video1 = videoRepository.save(new Video("First liked", "Desc", "v1.mp4", "v1.webp", 10.0, 1920, 1080, alice));
        video2 = videoRepository.save(new Video("Second liked", "Desc", "v2.mp4", "v2.webp", 20.0, 1920, 1080, bob));
        video3 = videoRepository.save(new Video("Third liked", "Desc", "v3.mp4", "v3.webp", 30.0, 1920, 1080, alice));
        aliceToken = jwtService.generateToken(alice);
        bobToken = jwtService.generateToken(bob);
    }

    @Test
    void anonymousRequestsReturn401() throws Exception {
        mockMvc.perform(get("/api/users/me/liked-videos")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/liked-videos/summary")).andExpect(status().isUnauthorized());
    }

    @Test
    void emptyListAndSummaryReturnZeroAndEmptyContent() throws Exception {
        mockMvc.perform(get("/api/users/me/liked-videos")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isEmpty())
                .andExpect(jsonPath("$.totalElements").value(0))
                .andExpect(jsonPath("$.last").value(true));

        mockMvc.perform(get("/api/users/me/liked-videos/summary")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoCount").value(0))
                .andExpect(jsonPath("$.thumbnail").isEmpty());
    }

    @Test
    void likeAppearsUnlikeDisappearsAndCascadeOnDeleteRemovesLike() throws Exception {
        // Like video1 -> appears in liked-videos and summary, not in /api/users/me/playlists
        mockMvc.perform(put("/api/videos/" + video1.getId() + "/like")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.likedByMe").value(true));

        mockMvc.perform(get("/api/users/me/liked-videos")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].title", contains("First liked")))
                .andExpect(jsonPath("$.content[0].addedAt").isNotEmpty())
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(get("/api/users/me/liked-videos/summary")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoCount").value(1))
                .andExpect(jsonPath("$.thumbnail").value("v1.webp"));

        mockMvc.perform(get("/api/users/me/playlists")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].name", not(hasItem("Liked videos"))));

        // Unlike video1 -> disappears from liked-videos and like_count stays consistent
        mockMvc.perform(delete("/api/videos/" + video1.getId() + "/like")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.likedByMe").value(false))
                .andExpect(jsonPath("$.likeCount").value(0));

        mockMvc.perform(get("/api/users/me/liked-videos")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isEmpty())
                .andExpect(jsonPath("$.totalElements").value(0));

        // Like video1 again, then delete video1 -> cascade removes it from liked-videos
        mockMvc.perform(put("/api/videos/" + video1.getId() + "/like")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isOk());

        mockMvc.perform(delete("/api/videos/" + video1.getId())
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isNoContent());

        entityManager.flush();
        entityManager.clear();

        mockMvc.perform(get("/api/users/me/liked-videos")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isEmpty())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void ordersNewestLikeFirstPaginatesAndIsolatesByUser() throws Exception {
        // Bob likes video2 -> must not appear in Alice's list
        mockMvc.perform(put("/api/videos/" + video2.getId() + "/like")
                        .header("Authorization", bearer(bobToken)))
                .andExpect(status().isOk());

        // Alice likes video1, video2, video3 with deterministic timestamps (video2 & video3 share timestamp -> video3 id > video2 id)
        Instant t1 = Instant.parse("2026-11-20T10:00:00Z");
        Instant t2 = Instant.parse("2026-11-22T10:00:00Z");
        jdbcTemplate.update("INSERT INTO video_likes (user_id, video_id, created_at) VALUES (?, ?, ?)",
                alice.getId(), video1.getId(), Timestamp.from(t1));
        jdbcTemplate.update("INSERT INTO video_likes (user_id, video_id, created_at) VALUES (?, ?, ?)",
                alice.getId(), video2.getId(), Timestamp.from(t2));
        jdbcTemplate.update("INSERT INTO video_likes (user_id, video_id, created_at) VALUES (?, ?, ?)",
                alice.getId(), video3.getId(), Timestamp.from(t2));

        // Page 0 (size=2): video3, video2
        mockMvc.perform(get("/api/users/me/liked-videos").param("page", "0").param("size", "2")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].title", contains("Third liked", "Second liked")))
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.last").value(false));

        // Page 1 (size=2): video1
        mockMvc.perform(get("/api/users/me/liked-videos").param("page", "1").param("size", "2")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].title", contains("First liked")))
                .andExpect(jsonPath("$.last").value(true));

        // Summary reflects only Alice's 3 likes and newest thumbnail
        mockMvc.perform(get("/api/users/me/liked-videos/summary")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoCount").value(3))
                .andExpect(jsonPath("$.thumbnail").value("v3.webp"));

        // Bob only sees his own 1 like
        mockMvc.perform(get("/api/users/me/liked-videos")
                        .header("Authorization", bearer(bobToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[*].title", contains("Second liked")))
                .andExpect(jsonPath("$.totalElements").value(1));

        // Invalid pagination parameters -> 400
        mockMvc.perform(get("/api/users/me/liked-videos").param("page", "-1")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/users/me/liked-videos").param("size", "0")
                        .header("Authorization", bearer(aliceToken)))
                .andExpect(status().isBadRequest());
    }

    @Test
    void likedVideosNameIsReservedOnCreateAndRename() throws Exception {
        mockMvc.perform(post("/api/users/me/playlists")
                        .header("Authorization", bearer(aliceToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"  liked videos  \"}"))
                .andExpect(status().isBadRequest());

        Playlist custom = playlistRepository.saveAndFlush(new Playlist(alice, "Weekend"));
        mockMvc.perform(put("/api/playlists/" + custom.getId())
                        .header("Authorization", bearer(aliceToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"LIKED VIDEOS\"}"))
                .andExpect(status().isBadRequest());

        assertThat(videoLikeRepository.countByUserId(alice.getId())).isZero();
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }
}
