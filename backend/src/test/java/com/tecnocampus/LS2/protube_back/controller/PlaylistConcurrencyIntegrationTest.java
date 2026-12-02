package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.domain.Playlist;
import com.tecnocampus.LS2.protube_back.domain.User;
import com.tecnocampus.LS2.protube_back.domain.Video;
import com.tecnocampus.LS2.protube_back.repository.PlaylistRepository;
import com.tecnocampus.LS2.protube_back.repository.PlaylistVideoRepository;
import com.tecnocampus.LS2.protube_back.repository.UserRepository;
import com.tecnocampus.LS2.protube_back.repository.VideoRepository;
import com.tecnocampus.LS2.protube_back.security.JwtService;
import com.tecnocampus.LS2.protube_back.services.PlaylistService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.RequestBuilder;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

/**
 * Concurrent first requests on playlists, with real commits (no test transaction): "Watch later" creation and
 * adding the same video must be idempotent, never 409 or 500.
 */
@SpringBootTest(properties = "pro_tube.store.dir=target/test-store/")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PlaylistConcurrencyIntegrationTest {

    private static final int THREADS = 8;

    @Autowired
    MockMvc mockMvc;

    @Autowired
    UserRepository userRepository;

    @Autowired
    VideoRepository videoRepository;

    @Autowired
    PlaylistRepository playlistRepository;

    @Autowired
    PlaylistVideoRepository playlistVideoRepository;

    @Autowired
    JwtService jwtService;

    private User owner;
    private Video video;
    private String token;

    @BeforeEach
    void setUp() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        owner = userRepository.save(new User("pl_conc_" + suffix, "pl_conc_" + suffix + "@example.com", "pass"));
        video = videoRepository.save(new Video("Concurrent video", "conc_" + suffix + ".mp4", owner));
        token = jwtService.generateToken(owner);
    }

    @AfterEach
    void tearDown() {
        // Playlists and their entries cascade from the owner and the video (ON DELETE CASCADE)
        videoRepository.deleteById(video.getId());
        userRepository.deleteById(owner.getId());
    }

    @Test
    void concurrentFirstListingsCreateWatchLaterOnce() throws Exception {
        List<Integer> statuses = runConcurrently(() -> get("/api/users/me/playlists")
                .header("Authorization", "Bearer " + token));

        assertThat(statuses).containsOnly(200);
        assertThat(playlistRepository.findByOwnerIdOrderByCreatedAtAscIdAsc(owner.getId()))
                .extracting(Playlist::getName)
                .containsExactly(PlaylistService.WATCH_LATER_NAME);
    }

    @Test
    void concurrentAddsOfTheSameVideoAreIdempotent() throws Exception {
        Playlist playlist = playlistRepository.saveAndFlush(new Playlist(owner, "Queue"));

        List<Integer> statuses = runConcurrently(() -> put("/api/playlists/" + playlist.getId()
                + "/videos/" + video.getId()).header("Authorization", "Bearer " + token));

        assertThat(statuses).containsOnly(200);
        assertThat(playlistVideoRepository.countByPlaylistId(playlist.getId())).isEqualTo(1L);
    }

    /** Runs THREADS requests at once; each thread builds its own request (builders are not thread-safe). */
    private List<Integer> runConcurrently(Supplier<RequestBuilder> request) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(THREADS);
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<Integer>> futures = new ArrayList<>();
            for (int i = 0; i < THREADS; i++) {
                futures.add(pool.submit(() -> {
                    start.await();
                    return mockMvc.perform(request.get()).andReturn().getResponse().getStatus();
                }));
            }
            start.countDown();
            List<Integer> statuses = new ArrayList<>();
            for (Future<Integer> future : futures) {
                statuses.add(future.get(30, TimeUnit.SECONDS));
            }
            return statuses;
        } finally {
            pool.shutdownNow();
        }
    }
}
