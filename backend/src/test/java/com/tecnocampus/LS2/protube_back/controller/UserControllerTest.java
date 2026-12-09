package com.tecnocampus.LS2.protube_back.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tecnocampus.LS2.protube_back.configuration.SecurityConfig;
import com.tecnocampus.LS2.protube_back.dto.*;
import com.tecnocampus.LS2.protube_back.exception.InvalidRequestException;
import com.tecnocampus.LS2.protube_back.exception.NotFoundException;
import com.tecnocampus.LS2.protube_back.security.RestAuthenticationEntryPoint;
import com.tecnocampus.LS2.protube_back.services.AnalyticsService;
import com.tecnocampus.LS2.protube_back.services.HistoryService;
import com.tecnocampus.LS2.protube_back.services.PlaylistService;
import com.tecnocampus.LS2.protube_back.services.SubscriptionService;
import com.tecnocampus.LS2.protube_back.services.UserService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(UserController.class)
@Import({SecurityConfig.class, RestAuthenticationEntryPoint.class})
@ActiveProfiles("test")
class UserControllerTest {

    @Autowired
    MockMvc mockMvc;

    @Autowired
    ObjectMapper objectMapper;

    @MockBean
    UserService userService;

    @MockBean
    AnalyticsService analyticsService;

    @MockBean
    SubscriptionService subscriptionService;

    @MockBean
    HistoryService historyService;

    @MockBean
    PlaylistService playlistService;

    @Test
    void getPublicProfileReturns200ForUnauthenticatedUser() throws Exception {
        var video = new VideoSummaryDto(1L, "My Video", "alice", 12.0, 10L, "thumb.webp");
        var profile = new UserProfileDto(1L, "alice", "Alice Wonder", "/media/avatars/a.png", "Alice bio", List.of(video), 3, false);

        when(userService.getPublicProfile("alice", null)).thenReturn(profile);

        mockMvc.perform(get("/api/users/alice"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("alice"))
                .andExpect(jsonPath("$.displayName").value("Alice Wonder"))
                .andExpect(jsonPath("$.avatarUrl").value("/media/avatars/a.png"))
                .andExpect(jsonPath("$.description").value("Alice bio"))
                .andExpect(jsonPath("$.videos[0].title").value("My Video"))
                .andExpect(jsonPath("$.subscriberCount").value(3))
                .andExpect(jsonPath("$.subscribedByMe").value(false));
    }

    @Test
    @WithMockUser(username = "bob")
    void getPublicProfilePassesTheViewerWhenAuthenticated() throws Exception {
        var profile = new UserProfileDto(1L, "alice", null, null, null, List.of(), 1, true);
        when(userService.getPublicProfile("alice", "bob")).thenReturn(profile);

        mockMvc.perform(get("/api/users/alice"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.subscriberCount").value(1))
                .andExpect(jsonPath("$.subscribedByMe").value(true));
    }

    @Test
    @WithMockUser(username = "bob")
    void subscribeAndUnsubscribeReturnTheNewStatus() throws Exception {
        when(subscriptionService.subscribe("bob", "alice")).thenReturn(new SubscriptionStatusDto("alice", 1, true));
        when(subscriptionService.unsubscribe("bob", "alice")).thenReturn(new SubscriptionStatusDto("alice", 0, false));

        mockMvc.perform(put("/api/users/alice/subscription"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("alice"))
                .andExpect(jsonPath("$.subscriberCount").value(1))
                .andExpect(jsonPath("$.subscribedByMe").value(true));

        mockMvc.perform(delete("/api/users/alice/subscription"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.subscriberCount").value(0))
                .andExpect(jsonPath("$.subscribedByMe").value(false));
    }

    @Test
    void subscriptionEndpointsReturn401WhenUnauthenticated() throws Exception {
        mockMvc.perform(put("/api/users/alice/subscription")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/users/alice/subscription")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/subscriptions")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/feed")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/history")).andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/users/me/history")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/playlists")).andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/users/me/playlists")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Favorites\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/liked-videos")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/users/me/liked-videos/summary")).andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "bob")
    void subscribeMapsServiceErrorsTo404And400() throws Exception {
        when(subscriptionService.subscribe("bob", "ghost")).thenThrow(new NotFoundException("User not found: ghost"));
        when(subscriptionService.subscribe("bob", "bob"))
                .thenThrow(new InvalidRequestException("You cannot subscribe to your own channel"));

        mockMvc.perform(put("/api/users/ghost/subscription")).andExpect(status().isNotFound());
        mockMvc.perform(put("/api/users/bob/subscription")).andExpect(status().isBadRequest());
    }

    @Test
    @WithMockUser(username = "bob")
    void getMySubscriptionsAndFeedReturn200() throws Exception {
        when(subscriptionService.getSubscriptions("bob")).thenReturn(List.of(
                new ChannelDto(1L, "alice", "Alice", null, 5, Instant.parse("2026-11-20T10:00:00Z"))));
        var video = new VideoSummaryDto(7L, "New", "alice", 10.0, 0L, null);
        when(subscriptionService.getFeed("bob", 1, 5))
                .thenReturn(new PageDto<>(List.of(video), 1, 5, 6, 2, true));

        mockMvc.perform(get("/api/users/me/subscriptions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].username").value("alice"))
                .andExpect(jsonPath("$[0].subscriberCount").value(5));

        mockMvc.perform(get("/api/users/me/feed").param("page", "1").param("size", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(7))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.last").value(true));
    }

    @Test
    @WithMockUser(username = "bob")
    void getAndClearMyHistoryReturn200And204() throws Exception {
        var item = new HistoryVideoDto(9L, "Watched", "alice", 15.0, 3L, "thumb.webp",
                Instant.parse("2026-11-24T18:30:00Z"));
        when(historyService.getHistory("bob", 0, 12))
                .thenReturn(new PageDto<>(List.of(item), 0, 12, 1, 1, true));

        mockMvc.perform(get("/api/users/me/history"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(9))
                .andExpect(jsonPath("$.content[0].title").value("Watched"))
                .andExpect(jsonPath("$.content[0].lastViewedAt").value("2026-11-24T18:30:00Z"))
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(delete("/api/users/me/history"))
                .andExpect(status().isNoContent());
        verify(historyService).clearHistory("bob");
    }

    @Test
    @WithMockUser(username = "bob")
    void getAndCreateMyPlaylistsReturn200And201() throws Exception {
        var watchLater = new PlaylistSummaryDto(1L, "Watch later", true, 2L, true,
                Instant.parse("2026-11-24T10:00:00Z"));
        var created = new PlaylistSummaryDto(2L, "Favorites", false, 0L, false,
                Instant.parse("2026-11-25T10:00:00Z"));

        when(playlistService.getMyPlaylists("bob", 10L)).thenReturn(List.of(watchLater));
        when(playlistService.createPlaylist("bob", "Favorites")).thenReturn(created);

        mockMvc.perform(get("/api/users/me/playlists").param("videoId", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(1))
                .andExpect(jsonPath("$[0].name").value("Watch later"))
                .andExpect(jsonPath("$[0].watchLater").value(true))
                .andExpect(jsonPath("$[0].containsVideo").value(true));

        mockMvc.perform(post("/api/users/me/playlists")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new PlaylistRequestDto("Favorites"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(2))
                .andExpect(jsonPath("$.name").value("Favorites"));
    }

    @Test
    @WithMockUser(username = "bob")
    void getMyLikedVideosAndSummaryReturn200() throws Exception {
        var liked = new PlaylistVideoDto(15L, "Liked clip", "alice", 20.0, 8L, "15.webp",
                Instant.parse("2026-11-26T12:00:00Z"));
        when(playlistService.getLikedVideos("bob", 0, 12))
                .thenReturn(new PageDto<>(List.of(liked), 0, 12, 1, 1, true));
        when(playlistService.getLikedVideosSummary("bob"))
                .thenReturn(new LikedVideosSummaryDto(1L, "15.webp"));

        mockMvc.perform(get("/api/users/me/liked-videos"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(15))
                .andExpect(jsonPath("$.content[0].title").value("Liked clip"))
                .andExpect(jsonPath("$.content[0].addedAt").value("2026-11-26T12:00:00Z"))
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(get("/api/users/me/liked-videos/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoCount").value(1))
                .andExpect(jsonPath("$.thumbnail").value("15.webp"));
    }

    @Test
    void getPublicProfileReturns404WhenNotFound() throws Exception {
        when(userService.getPublicProfile("unknown", null)).thenThrow(new NotFoundException("User not found: unknown"));

        mockMvc.perform(get("/api/users/unknown"))
                .andExpect(status().isNotFound());
    }

    @Test
    @WithMockUser(username = "alice")
    void getMeReturns200WhenAuthenticated() throws Exception {
        var userDto = new UserDto(1L, "alice", "alice@example.com", "Alice Wonder", "/media/avatars/a.png", "Bio");
        when(userService.getOwnProfile("alice")).thenReturn(userDto);

        mockMvc.perform(get("/api/users/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("alice"))
                .andExpect(jsonPath("$.email").value("alice@example.com"))
                .andExpect(jsonPath("$.displayName").value("Alice Wonder"));
    }

    @Test
    void getMeReturns401WhenUnauthenticated() throws Exception {
        mockMvc.perform(get("/api/users/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "alice")
    void getMyAnalyticsReturns200WhenAuthenticated() throws Exception {
        var totals = new AnalyticsTotalsDto(2, 100, 15, 8);
        var video = new VideoAnalyticsDto(
                10L,
                "Demo Video",
                "/media/thumb.webp",
                Instant.parse("2026-11-01T12:00:00Z"),
                45.5,
                100,
                15,
                8
        );
        var dailyViews = List.of(new DailyViewsDto("2026-11-04", 5, 3, 2));
        var analyticsDto = new UserAnalyticsDto(totals, List.of(video), dailyViews);

        when(analyticsService.getUserAnalytics("alice")).thenReturn(analyticsDto);

        mockMvc.perform(get("/api/users/me/analytics"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totals.videos").value(2))
                .andExpect(jsonPath("$.totals.views").value(100))
                .andExpect(jsonPath("$.totals.likes").value(15))
                .andExpect(jsonPath("$.totals.comments").value(8))
                .andExpect(jsonPath("$.videos[0].id").value(10))
                .andExpect(jsonPath("$.videos[0].title").value("Demo Video"))
                .andExpect(jsonPath("$.videos[0].duration").value(45.5))
                .andExpect(jsonPath("$.videos[0].views").value(100))
                .andExpect(jsonPath("$.videos[0].likes").value(15))
                .andExpect(jsonPath("$.videos[0].comments").value(8))
                .andExpect(jsonPath("$.viewsPerDay[0].date").value("2026-11-04"))
                .andExpect(jsonPath("$.viewsPerDay[0].views").value(5))
                .andExpect(jsonPath("$.viewsPerDay[0].authenticatedViews").value(3))
                .andExpect(jsonPath("$.viewsPerDay[0].anonymousViews").value(2));
    }

    @Test
    void getMyAnalyticsReturns401WhenUnauthenticated() throws Exception {
        mockMvc.perform(get("/api/users/me/analytics"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "alice")
    void updateMeReturns200WhenValid() throws Exception {
        var request = new UpdateProfileRequestDto("New Alice", "Updated bio");
        var updated = new UserDto(1L, "alice", "alice@example.com", "New Alice", "/media/avatars/a.png", "Updated bio");

        when(userService.updateOwnProfile(eq("alice"), any(UpdateProfileRequestDto.class))).thenReturn(updated);

        mockMvc.perform(put("/api/users/me")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("New Alice"))
                .andExpect(jsonPath("$.description").value("Updated bio"));
    }

    @Test
    void updateMeReturns401WhenUnauthenticated() throws Exception {
        var request = new UpdateProfileRequestDto("New Alice", "Updated bio");

        mockMvc.perform(put("/api/users/me")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "alice")
    void updateMeReturns400WhenDisplayNameTooLong() throws Exception {
        String longName = "a".repeat(101);
        var request = new UpdateProfileRequestDto(longName, "Bio");

        mockMvc.perform(put("/api/users/me")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest());
    }

    @Test
    @WithMockUser(username = "alice")
    void uploadAvatarReturns200WhenValid() throws Exception {
        MockMultipartFile avatar = new MockMultipartFile("avatar", "profile.png", "image/png", "fake-png-content".getBytes());
        var updated = new UserDto(1L, "alice", "alice@example.com", "Alice", "/media/avatars/uuid.png", "Bio");

        when(userService.updateAvatar(eq("alice"), any())).thenReturn(updated);

        mockMvc.perform(multipart("/api/users/me/avatar").file(avatar))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").value("/media/avatars/uuid.png"));
    }

    @Test
    void uploadAvatarReturns401WhenUnauthenticated() throws Exception {
        MockMultipartFile avatar = new MockMultipartFile("avatar", "profile.png", "image/png", "fake-png-content".getBytes());

        mockMvc.perform(multipart("/api/users/me/avatar").file(avatar))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "alice")
    void uploadAvatarReturns400WhenInvalid() throws Exception {
        MockMultipartFile badFile = new MockMultipartFile("avatar", "bad.txt", "text/plain", "text".getBytes());
        when(userService.updateAvatar(eq("alice"), any()))
                .thenThrow(new InvalidRequestException("Invalid image format"));

        mockMvc.perform(multipart("/api/users/me/avatar").file(badFile))
                .andExpect(status().isBadRequest());
    }

    @Test
    void directControllerCallsThrowBadCredentialsWhenPrincipalNull() {
        UserController controller = new UserController(userService, analyticsService, subscriptionService,
                historyService, playlistService);
        assertThatThrownBy(() -> controller.getMe(null))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Authentication required");

        assertThatThrownBy(() -> controller.getMyAnalytics(null))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Authentication required");

        assertThatThrownBy(() -> controller.updateMe(new UpdateProfileRequestDto("A", "B"), null))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Authentication required");

        assertThatThrownBy(() -> controller.uploadAvatar(null, null))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Authentication required");

        assertThatThrownBy(() -> controller.subscribe("alice", null)).isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> controller.unsubscribe("alice", null)).isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> controller.getMySubscriptions(null)).isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> controller.getMyFeed(0, 12, null)).isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> controller.getMyHistory(0, 12, null)).isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> controller.clearMyHistory(null)).isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> controller.getMyPlaylists(null, null)).isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> controller.createMyPlaylist(new PlaylistRequestDto("A"), null))
                .isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> controller.getMyLikedVideos(0, 12, null))
                .isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> controller.getMyLikedVideosSummary(null))
                .isInstanceOf(BadCredentialsException.class);
    }

    @Test
    @WithMockUser(username = "alice")
    void uploadAvatarIgnoresPartNamedFile() throws Exception {
        // Only the multipart part "avatar" is accepted: a "file" part reaches the service as a missing avatar
        MockMultipartFile file = new MockMultipartFile("file", "test.png", "image/png", new byte[]{1});
        when(userService.updateAvatar(eq("alice"), isNull()))
                .thenThrow(new InvalidRequestException("Avatar file is required and must not be empty"));

        mockMvc.perform(multipart("/api/users/me/avatar").file(file))
                .andExpect(status().isBadRequest());

        verify(userService).updateAvatar(eq("alice"), isNull());
    }
}
