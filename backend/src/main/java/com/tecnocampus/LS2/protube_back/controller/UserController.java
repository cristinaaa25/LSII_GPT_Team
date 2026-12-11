/**
 * @file UserController.java
 * @description REST API controller exposing endpoints for authenticated user profiles,
 * analytics, avatar uploads, subscriptions, personalized feeds, watch history, playlists,
 * liked videos, and public user channels within the ProTube backend application.
 */

package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.dto.ChannelDto;
import com.tecnocampus.LS2.protube_back.dto.HistoryVideoDto;
import com.tecnocampus.LS2.protube_back.dto.LikedVideosSummaryDto;
import com.tecnocampus.LS2.protube_back.dto.PageDto;
import com.tecnocampus.LS2.protube_back.dto.PlaylistRequestDto;
import com.tecnocampus.LS2.protube_back.dto.PlaylistSummaryDto;
import com.tecnocampus.LS2.protube_back.dto.PlaylistVideoDto;
import com.tecnocampus.LS2.protube_back.dto.SubscriptionStatusDto;
import com.tecnocampus.LS2.protube_back.dto.UpdateProfileRequestDto;
import com.tecnocampus.LS2.protube_back.dto.UserAnalyticsDto;
import com.tecnocampus.LS2.protube_back.dto.UserDto;
import com.tecnocampus.LS2.protube_back.dto.UserProfileDto;
import com.tecnocampus.LS2.protube_back.dto.VideoSummaryDto;
import com.tecnocampus.LS2.protube_back.services.AnalyticsService;
import com.tecnocampus.LS2.protube_back.services.HistoryService;
import com.tecnocampus.LS2.protube_back.services.PlaylistService;
import com.tecnocampus.LS2.protube_back.services.SubscriptionService;
import com.tecnocampus.LS2.protube_back.services.UserService;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.net.URI;
import java.security.Principal;
import java.util.List;

/**
 * Class UserController
 *
 * Coordinates HTTP requests under {@code /api/users} across profile, analytics,
 * subscription, history, playlist, and public channel operations.
 */
@RestController
@RequestMapping("/api/users")
public class UserController {

    /** Service handling user profiles and public channel videos. */
    private final UserService userService;

    /** Service computing creator and user analytics metrics. */
    private final AnalyticsService analyticsService;

    /** Service managing channel subscriptions and subscription feeds. */
    private final SubscriptionService subscriptionService;

    /** Service managing user watch history entries. */
    private final HistoryService historyService;

    /** Service managing custom playlists, Watch later, and liked videos. */
    private final PlaylistService playlistService;

    /**
     * Constructs a new UserController injecting all required domain services.
     *
     * @param userService         Service for user profile operations.
     * @param analyticsService    Service for analytics retrieval.
     * @param subscriptionService Service for subscription and feed operations.
     * @param historyService      Service for watch history management.
     * @param playlistService     Service for playlist and liked video operations.
     */
    public UserController(UserService userService, AnalyticsService analyticsService,
                          SubscriptionService subscriptionService, HistoryService historyService,
                          PlaylistService playlistService) {
        this.userService = userService;
        this.analyticsService = analyticsService;
        this.subscriptionService = subscriptionService;
        this.historyService = historyService;
        this.playlistService = playlistService;
    }

    /**
     * Retrieves the authenticated user's own account profile.
     *
     * @param principal Security principal representing the authenticated user.
     * @return HTTP 200 with {@link UserDto}.
     */
    @GetMapping("/me")
    public ResponseEntity<UserDto> getMe(Principal principal) {
        requireAuthenticatedPrincipal(principal);
        UserDto ownProfile = userService.getOwnProfile(principal.getName());
        return ResponseEntity.ok(ownProfile);
    }

    /**
     * Retrieves analytics metrics for the currently authenticated user.
     *
     * @param principal Security principal representing the authenticated user.
     * @return HTTP 200 with {@link UserAnalyticsDto}.
     */
    @GetMapping("/me/analytics")
    public ResponseEntity<UserAnalyticsDto> getMyAnalytics(Principal principal) {
        requireAuthenticatedPrincipal(principal);
        UserAnalyticsDto analytics = analyticsService.getUserAnalytics(principal.getName());
        return ResponseEntity.ok(analytics);
    }

    /**
     * Updates profile attributes for the currently authenticated user.
     *
     * @param request   Validated profile update payload.
     * @param principal Security principal representing the authenticated user.
     * @return HTTP 200 with updated {@link UserDto}.
     */
    @PutMapping("/me")
    public ResponseEntity<UserDto> updateMe(
            @Valid @RequestBody UpdateProfileRequestDto request,
            Principal principal) {
        requireAuthenticatedPrincipal(principal);
        UserDto updatedProfile = userService.updateOwnProfile(principal.getName(), request);
        return ResponseEntity.ok(updatedProfile);
    }

    /**
     * Uploads and updates the avatar image for the currently authenticated user.
     *
     * @param avatar    Multipart image file uploaded under the {@code avatar} field.
     * @param principal Security principal representing the authenticated user.
     * @return HTTP 200 with updated {@link UserDto}.
     */
    @PostMapping(value = "/me/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<UserDto> uploadAvatar(
            @RequestParam(value = "avatar", required = false) MultipartFile avatar,
            Principal principal) {
        requireAuthenticatedPrincipal(principal);
        UserDto updatedProfile = userService.updateAvatar(principal.getName(), avatar);
        return ResponseEntity.ok(updatedProfile);
    }

    /**
     * Lists channels the current user is subscribed to, ordered most recent subscription first.
     *
     * @param principal Security principal representing the authenticated user.
     * @return HTTP 200 with list of {@link ChannelDto}.
     */
    @GetMapping("/me/subscriptions")
    public ResponseEntity<List<ChannelDto>> getMySubscriptions(Principal principal) {
        requireAuthenticatedPrincipal(principal);
        List<ChannelDto> subscriptions = subscriptionService.getSubscriptions(principal.getName());
        return ResponseEntity.ok(subscriptions);
    }

    /**
     * Retrieves a paginated feed of videos from subscribed channels, newest first.
     *
     * @param page      Zero-based page index (defaults to 0).
     * @param size      Page size (defaults to 12).
     * @param principal Security principal representing the authenticated user.
     * @return HTTP 200 with paginated {@link PageDto} of {@link VideoSummaryDto}.
     */
    @GetMapping("/me/feed")
    public ResponseEntity<PageDto<VideoSummaryDto>> getMyFeed(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size,
            Principal principal) {
        requireAuthenticatedPrincipal(principal);
        PageDto<VideoSummaryDto> feedPage = subscriptionService.getFeed(principal.getName(), page, size);
        return ResponseEntity.ok(feedPage);
    }

    /**
     * Retrieves distinct videos viewed by the current user, ordered most recent view first.
     *
     * @param page      Zero-based page index (defaults to 0).
     * @param size      Page size (defaults to 12).
     * @param principal Security principal representing the authenticated user.
     * @return HTTP 200 with paginated {@link PageDto} of {@link HistoryVideoDto}.
     */
    @GetMapping("/me/history")
    public ResponseEntity<PageDto<HistoryVideoDto>> getMyHistory(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size,
            Principal principal) {
        requireAuthenticatedPrincipal(principal);
        PageDto<HistoryVideoDto> historyPage = historyService.getHistory(principal.getName(), page, size);
        return ResponseEntity.ok(historyPage);
    }

    /**
     * Clears the current user's watch history without changing video view counts or analytics.
     *
     * @param principal Security principal representing the authenticated user.
     * @return HTTP 204 No Content.
     */
    @DeleteMapping("/me/history")
    public ResponseEntity<Void> clearMyHistory(Principal principal) {
        requireAuthenticatedPrincipal(principal);
        historyService.clearHistory(principal.getName());
        return ResponseEntity.noContent().build();
    }

    /**
     * Lists the current user's playlists ("Watch later" first, created on first use).
     *
     * @param videoId   Optional video ID to flag membership in each returned playlist.
     * @param principal Security principal representing the authenticated user.
     * @return HTTP 200 with list of {@link PlaylistSummaryDto}.
     */
    @GetMapping("/me/playlists")
    public ResponseEntity<List<PlaylistSummaryDto>> getMyPlaylists(
            @RequestParam(value = "videoId", required = false) Long videoId,
            Principal principal) {
        requireAuthenticatedPrincipal(principal);
        List<PlaylistSummaryDto> playlists = playlistService.getMyPlaylists(principal.getName(), videoId);
        return ResponseEntity.ok(playlists);
    }

    /**
     * Creates a custom private playlist for the current user.
     *
     * @param request   Validated playlist creation request containing the playlist name.
     * @param principal Security principal representing the authenticated user.
     * @return HTTP 201 Created with {@link PlaylistSummaryDto} and Location header.
     */
    @PostMapping("/me/playlists")
    public ResponseEntity<PlaylistSummaryDto> createMyPlaylist(
            @Valid @RequestBody PlaylistRequestDto request,
            Principal principal) {
        requireAuthenticatedPrincipal(principal);
        PlaylistSummaryDto created = playlistService.createPlaylist(principal.getName(), request.name());
        URI locationUri = URI.create("/api/playlists/" + created.id());
        return ResponseEntity.created(locationUri).body(created);
    }

    /**
     * Retrieves a paginated list of videos liked by the current user, newest like first.
     *
     * @param page      Zero-based page index (defaults to 0).
     * @param size      Page size (defaults to 12).
     * @param principal Security principal representing the authenticated user.
     * @return HTTP 200 with paginated {@link PageDto} of {@link PlaylistVideoDto}.
     */
    @GetMapping("/me/liked-videos")
    public ResponseEntity<PageDto<PlaylistVideoDto>> getMyLikedVideos(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size,
            Principal principal) {
        requireAuthenticatedPrincipal(principal);
        PageDto<PlaylistVideoDto> likedPage = playlistService.getLikedVideos(principal.getName(), page, size);
        return ResponseEntity.ok(likedPage);
    }

    /**
     * Retrieves total count and newest liked thumbnail for the derived "Liked videos" card.
     *
     * @param principal Security principal representing the authenticated user.
     * @return HTTP 200 with {@link LikedVideosSummaryDto}.
     */
    @GetMapping("/me/liked-videos/summary")
    public ResponseEntity<LikedVideosSummaryDto> getMyLikedVideosSummary(Principal principal) {
        requireAuthenticatedPrincipal(principal);
        LikedVideosSummaryDto summary = playlistService.getLikedVideosSummary(principal.getName());
        return ResponseEntity.ok(summary);
    }

    /**
     * Public profile endpoint; {@code subscribedByMe} is false when the request carries no valid token.
     *
     * @param username  Target channel username.
     * @param principal Optional authenticated user principal.
     * @return HTTP 200 with {@link UserProfileDto}.
     */
    @GetMapping("/{username}")
    public ResponseEntity<UserProfileDto> getPublicProfile(@PathVariable("username") String username,
                                                           Principal principal) {
        String viewerName = principal != null ? principal.getName() : null;
        UserProfileDto publicProfile = userService.getPublicProfile(username, viewerName);
        return ResponseEntity.ok(publicProfile);
    }

    /**
     * Subscribes the current user to a target channel (idempotent).
     * Unknown user returns 404; subscribing to oneself returns 400.
     *
     * @param username  Target channel username.
     * @param principal Security principal representing the authenticated user.
     * @return HTTP 200 with updated {@link SubscriptionStatusDto}.
     */
    @PutMapping("/{username}/subscription")
    public ResponseEntity<SubscriptionStatusDto> subscribe(@PathVariable("username") String username,
                                                           Principal principal) {
        requireAuthenticatedPrincipal(principal);
        SubscriptionStatusDto status = subscriptionService.subscribe(principal.getName(), username);
        return ResponseEntity.ok(status);
    }

    /**
     * Unsubscribes the current user from a target channel (idempotent).
     * Unknown user returns 404; unsubscribing from oneself returns 400.
     *
     * @param username  Target channel username.
     * @param principal Security principal representing the authenticated user.
     * @return HTTP 200 with updated {@link SubscriptionStatusDto}.
     */
    @DeleteMapping("/{username}/subscription")
    public ResponseEntity<SubscriptionStatusDto> unsubscribe(@PathVariable("username") String username,
                                                             Principal principal) {
        requireAuthenticatedPrincipal(principal);
        SubscriptionStatusDto status = subscriptionService.unsubscribe(principal.getName(), username);
        return ResponseEntity.ok(status);
    }

    /**
     * Lists public videos uploaded by a given user channel.
     *
     * @param username Target channel username.
     * @param page     Zero-based page index (defaults to 0).
     * @param size     Page size (defaults to 12).
     * @return HTTP 200 with paginated {@link PageDto} of {@link VideoSummaryDto}.
     */
    @GetMapping("/{username}/videos")
    public ResponseEntity<PageDto<VideoSummaryDto>> getPublicVideos(
            @PathVariable("username") String username,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "12") int size) {
        PageDto<VideoSummaryDto> videosPage = userService.getPublicVideos(username, page, size);
        return ResponseEntity.ok(videosPage);
    }

    /**
     * Ensures a non-null authenticated principal is present before executing protected endpoints.
     */
    private static void requireAuthenticatedPrincipal(Principal principal) {
        if (principal == null) {
            throw new BadCredentialsException("Authentication required");
        }
    }
}