/**
 * @file PlaylistService.java
 * @description Service layer managing user playlists, the built-in "Watch later" list,
 * derived "Liked videos" summaries/pages, and idempotent video membership operations
 * within the ProTube backend application.
 */

package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.domain.Playlist;
import com.tecnocampus.LS2.protube_back.domain.User;
import com.tecnocampus.LS2.protube_back.domain.Video;
import com.tecnocampus.LS2.protube_back.dto.LikedVideosSummaryDto;
import com.tecnocampus.LS2.protube_back.dto.PageDto;
import com.tecnocampus.LS2.protube_back.dto.PlaylistDetailDto;
import com.tecnocampus.LS2.protube_back.dto.PlaylistSummaryDto;
import com.tecnocampus.LS2.protube_back.dto.PlaylistVideoDto;
import com.tecnocampus.LS2.protube_back.exception.ConflictException;
import com.tecnocampus.LS2.protube_back.exception.ForbiddenException;
import com.tecnocampus.LS2.protube_back.exception.InvalidRequestException;
import com.tecnocampus.LS2.protube_back.exception.NotFoundException;
import com.tecnocampus.LS2.protube_back.repository.PlaylistRepository;
import com.tecnocampus.LS2.protube_back.repository.PlaylistVideoRepository;
import com.tecnocampus.LS2.protube_back.repository.UserRepository;
import com.tecnocampus.LS2.protube_back.repository.VideoLikeRepository;
import com.tecnocampus.LS2.protube_back.repository.VideoRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Class PlaylistService
 *
 * Handles private user playlists and the built-in "Watch later" list.
 * <p>
 * "Watch later" is created on first use when listing playlists and cannot be renamed or deleted.
 * Adding and removing videos are idempotent.
 */
@Service
@Transactional
public class PlaylistService {

    /** Reserved system name for the built-in "Watch later" playlist. */
    public static final String WATCH_LATER_NAME = "Watch later";

    /** Reserved system name for the derived "Liked videos" view. */
    public static final String LIKED_VIDEOS_NAME = "Liked videos";

    /** Maximum allowed character length for user-defined playlist names. */
    public static final int MAX_NAME_LENGTH = 100;

    /** Repository for managing Playlist entities. */
    private final PlaylistRepository playlistRepository;

    /** Repository for managing associations between playlists and videos. */
    private final PlaylistVideoRepository playlistVideoRepository;

    /** Repository for resolving authenticated users. */
    private final UserRepository userRepository;

    /** Repository for verifying video existence. */
    private final VideoRepository videoRepository;

    /** Repository for querying user video likes. */
    private final VideoLikeRepository videoLikeRepository;

    /**
     * Constructs a new PlaylistService with all required persistence dependencies.
     *
     * @param playlistRepository      Repository for playlist records.
     * @param playlistVideoRepository Repository for playlist-video memberships.
     * @param userRepository          Repository for user accounts.
     * @param videoRepository         Repository for video records.
     * @param videoLikeRepository     Repository for liked video records.
     */
    public PlaylistService(PlaylistRepository playlistRepository,
                           PlaylistVideoRepository playlistVideoRepository,
                           UserRepository userRepository,
                           VideoRepository videoRepository,
                           VideoLikeRepository videoLikeRepository) {
        this.playlistRepository = playlistRepository;
        this.playlistVideoRepository = playlistVideoRepository;
        this.userRepository = userRepository;
        this.videoRepository = videoRepository;
        this.videoLikeRepository = videoLikeRepository;
    }

    /**
     * Lists the user's playlists with "Watch later" first (creating it on first use).
     * When {@code videoId} is provided, {@code containsVideo} indicates membership for each list.
     *
     * @param username Authenticated owner's username.
     * @param videoId  Optional video ID to check membership against each playlist.
     * @return Ordered list of {@link PlaylistSummaryDto} objects.
     */
    public List<PlaylistSummaryDto> getMyPlaylists(String username, Long videoId) {
        User owner = requireUser(username);

        // Ensure "Watch later" exists using an idempotent insert-if-absent operation
        if (playlistRepository.findByOwnerIdAndName(owner.getId(), WATCH_LATER_NAME).isEmpty()) {
            playlistRepository.insertIfAbsent(
                    owner.getId(),
                    WATCH_LATER_NAME,
                    Playlist.keyOf(WATCH_LATER_NAME),
                    Instant.now()
            );
        }

        List<Playlist> allPlaylists = playlistRepository.findByOwnerIdOrderByCreatedAtAscIdAsc(owner.getId());
        List<Long> playlistIds = allPlaylists.stream().map(Playlist::getId).toList();

        // Aggregate video counts per playlist in a single batch query when playlists exist
        Map<Long, Long> videoCountsByPlaylistId = new HashMap<>();
        if (!playlistIds.isEmpty()) {
            for (Object[] row : playlistVideoRepository.countVideosByPlaylistIds(playlistIds)) {
                Long playlistId = (Long) row[0];
                Long videoCount = (Long) row[1];
                videoCountsByPlaylistId.put(playlistId, videoCount);
            }
        }

        // Resolve which playlists contain the target video when videoId is specified
        Set<Long> containingPlaylistIds = videoId != null
                ? new HashSet<>(playlistVideoRepository.findPlaylistIdsContainingVideo(owner.getId(), videoId))
                : Set.of();

        // Place "Watch later" first, followed by custom playlists in creation order
        List<PlaylistSummaryDto> orderedSummaries = new ArrayList<>(allPlaylists.size());
        for (Playlist playlist : allPlaylists) {
            if (isWatchLater(playlist)) {
                long count = videoCountsByPlaylistId.getOrDefault(playlist.getId(), 0L);
                boolean containsTarget = containingPlaylistIds.contains(playlist.getId());
                orderedSummaries.add(toSummary(playlist, count, containsTarget));
            }
        }
        for (Playlist playlist : allPlaylists) {
            if (!isWatchLater(playlist)) {
                long count = videoCountsByPlaylistId.getOrDefault(playlist.getId(), 0L);
                boolean containsTarget = containingPlaylistIds.contains(playlist.getId());
                orderedSummaries.add(toSummary(playlist, count, containsTarget));
            }
        }

        return orderedSummaries;
    }

    /**
     * Creates a new custom playlist owned by the specified user after validating its name
     * and checking for duplicate names (case-insensitive via nameKey).
     *
     * @param username Authenticated owner's username.
     * @param rawName  Raw playlist name submitted by the client.
     * @return {@link PlaylistSummaryDto} representing the newly created playlist.
     */
    public PlaylistSummaryDto createPlaylist(String username, String rawName) {
        User owner = requireUser(username);
        String validatedName = validatePlaylistName(rawName);
        String normalizedNameKey = Playlist.keyOf(validatedName);

        if (playlistRepository.existsByOwnerIdAndNameKey(owner.getId(), normalizedNameKey)) {
            throw new ConflictException("A playlist named \"" + validatedName + "\" already exists");
        }

        Playlist newPlaylist = new Playlist(owner, validatedName);
        Playlist savedPlaylist = playlistRepository.saveAndFlush(newPlaylist);
        return toSummary(savedPlaylist, 0L, false);
    }

    /**
     * Retrieves full details and ordered video entries for a playlist owned by the user.
     *
     * @param username   Authenticated owner's username.
     * @param playlistId Target playlist identifier.
     * @return {@link PlaylistDetailDto} containing playlist metadata and videos.
     */
    @Transactional(readOnly = true)
    public PlaylistDetailDto getPlaylist(String username, Long playlistId) {
        User owner = requireUser(username);
        Playlist ownedPlaylist = requireOwnedPlaylist(playlistId, owner);
        List<PlaylistVideoDto> videosInPlaylist = playlistVideoRepository.findVideosInPlaylist(ownedPlaylist.getId());

        return new PlaylistDetailDto(
                ownedPlaylist.getId(),
                ownedPlaylist.getName(),
                isWatchLater(ownedPlaylist),
                ownedPlaylist.getCreatedAt(),
                videosInPlaylist
        );
    }

    /**
     * Renames an existing custom playlist while preventing modification of "Watch later"
     * and avoiding collisions with other playlists sharing the same normalized name.
     *
     * @param username   Authenticated owner's username.
     * @param playlistId Target playlist identifier.
     * @param rawName    New requested playlist name.
     * @return Updated {@link PlaylistSummaryDto}.
     */
    public PlaylistSummaryDto renamePlaylist(String username, Long playlistId, String rawName) {
        User owner = requireUser(username);
        Playlist ownedPlaylist = requireOwnedPlaylist(playlistId, owner);

        if (isWatchLater(ownedPlaylist)) {
            throw new InvalidRequestException("Watch later playlist cannot be renamed");
        }

        String validatedName = validatePlaylistName(rawName);
        String targetNameKey = Playlist.keyOf(validatedName);

        // Changing only the case of its own name is allowed; any other list with the same name ignoring case is not
        boolean isDifferentKey = !ownedPlaylist.getNameKey().equals(targetNameKey);
        if (isDifferentKey && playlistRepository.existsByOwnerIdAndNameKey(owner.getId(), targetNameKey)) {
            throw new ConflictException("A playlist named \"" + validatedName + "\" already exists");
        }

        ownedPlaylist.setName(validatedName);
        Playlist savedPlaylist = playlistRepository.saveAndFlush(ownedPlaylist);
        long currentVideoCount = playlistVideoRepository.countByPlaylistId(savedPlaylist.getId());
        return toSummary(savedPlaylist, currentVideoCount, false);
    }

    /**
     * Deletes a custom playlist owned by the user. Built-in "Watch later" playlists cannot be deleted.
     *
     * @param username   Authenticated owner's username.
     * @param playlistId Target playlist identifier.
     */
    public void deletePlaylist(String username, Long playlistId) {
        User owner = requireUser(username);
        Playlist ownedPlaylist = requireOwnedPlaylist(playlistId, owner);

        if (isWatchLater(ownedPlaylist)) {
            throw new InvalidRequestException("Watch later playlist cannot be deleted");
        }

        playlistRepository.delete(ownedPlaylist);
    }

    /**
     * Idempotently adds a video to a playlist owned by the user.
     *
     * @param username   Authenticated owner's username.
     * @param playlistId Target playlist identifier.
     * @param videoId    Target video identifier.
     * @return Updated {@link PlaylistSummaryDto} reflecting membership and video count.
     */
    public PlaylistSummaryDto addVideo(String username, Long playlistId, Long videoId) {
        User owner = requireUser(username);
        Playlist ownedPlaylist = requireOwnedPlaylist(playlistId, owner);
        Video existingVideo = requireVideo(videoId);

        // Insert-if-absent: adding the same video twice (even concurrently) is a no-op, never a 409
        playlistVideoRepository.insertIfAbsent(ownedPlaylist.getId(), existingVideo.getId(), Instant.now());

        long updatedVideoCount = playlistVideoRepository.countByPlaylistId(ownedPlaylist.getId());
        return toSummary(ownedPlaylist, updatedVideoCount, true);
    }

    /**
     * Paginated view of the current user's liked videos, newest like first.
     *
     * @param username Authenticated user's username.
     * @param page     Zero-based page index.
     * @param size     Page size.
     * @return Paginated {@link PageDto} of {@link PlaylistVideoDto}.
     */
    @Transactional(readOnly = true)
    public PageDto<PlaylistVideoDto> getLikedVideos(String username, int page, int size) {
        VideoService.validatePage(page, size);
        User owner = requireUser(username);
        PageRequest pageRequest = PageRequest.of(page, size);
        return PageDto.from(videoLikeRepository.findLikedVideosByUserId(owner.getId(), pageRequest));
    }

    /**
     * Count and newest thumbnail for the derived "Liked videos" system playlist.
     *
     * @param username Authenticated user's username.
     * @return {@link LikedVideosSummaryDto} with total likes count and latest thumbnail if available.
     */
    @Transactional(readOnly = true)
    public LikedVideosSummaryDto getLikedVideosSummary(String username) {
        User owner = requireUser(username);
        long totalLikedCount = videoLikeRepository.countByUserId(owner.getId());

        if (totalLikedCount == 0) {
            return new LikedVideosSummaryDto(0L, null);
        }

        List<String> latestThumbnails = videoLikeRepository.findLatestLikedThumbnailsByUserId(
                owner.getId(),
                PageRequest.of(0, 1)
        );
        String latestThumbnail = latestThumbnails.isEmpty() ? null : latestThumbnails.get(0);
        return new LikedVideosSummaryDto(totalLikedCount, latestThumbnail);
    }

    /**
     * Idempotently removes a video from a playlist owned by the user.
     *
     * @param username   Authenticated owner's username.
     * @param playlistId Target playlist identifier.
     * @param videoId    Target video identifier.
     * @return Updated {@link PlaylistSummaryDto} reflecting membership removal and count.
     */
    public PlaylistSummaryDto removeVideo(String username, Long playlistId, Long videoId) {
        User owner = requireUser(username);
        Playlist ownedPlaylist = requireOwnedPlaylist(playlistId, owner);
        Video existingVideo = requireVideo(videoId);

        playlistVideoRepository.deleteByPlaylistIdAndVideoId(ownedPlaylist.getId(), existingVideo.getId());
        long updatedVideoCount = playlistVideoRepository.countByPlaylistId(ownedPlaylist.getId());
        return toSummary(ownedPlaylist, updatedVideoCount, false);
    }

    /**
     * Checks whether a playlist corresponds to the built-in "Watch later" list.
     */
    private static boolean isWatchLater(Playlist playlist) {
        return WATCH_LATER_NAME.equals(playlist.getName());
    }

    /**
     * Maps a Playlist entity and its membership metadata to a PlaylistSummaryDto.
     */
    private static PlaylistSummaryDto toSummary(Playlist playlist, long videoCount, boolean containsVideo) {
        return new PlaylistSummaryDto(
                playlist.getId(),
                playlist.getName(),
                isWatchLater(playlist),
                videoCount,
                containsVideo,
                playlist.getCreatedAt()
        );
    }

    /**
     * Validates and trims a raw playlist name, rejecting blank names, excessive length,
     * and reserved system playlist names.
     */
    private static String validatePlaylistName(String rawName) {
        if (rawName == null || rawName.isBlank()) {
            throw new InvalidRequestException("Playlist name is required");
        }

        String trimmedName = rawName.trim();
        if (trimmedName.length() > MAX_NAME_LENGTH) {
            throw new InvalidRequestException("Playlist name must be at most " + MAX_NAME_LENGTH + " characters");
        }
        if (WATCH_LATER_NAME.equalsIgnoreCase(trimmedName)) {
            throw new InvalidRequestException("\"Watch later\" is a reserved playlist name");
        }
        if (LIKED_VIDEOS_NAME.equalsIgnoreCase(trimmedName)) {
            throw new InvalidRequestException("\"Liked videos\" is a reserved playlist name");
        }

        return trimmedName;
    }

    /**
     * Resolves the authenticated User entity or throws BadCredentialsException if missing.
     */
    private User requireUser(String username) {
        if (username == null || username.isBlank()) {
            throw new BadCredentialsException("Authentication required");
        }
        return userRepository.findByUsername(username.trim())
                .orElseThrow(() -> new BadCredentialsException("Authentication required"));
    }

    /**
     * Loads a playlist by ID and verifies that the given user is its owner.
     */
    private Playlist requireOwnedPlaylist(Long playlistId, User owner) {
        Playlist playlist = playlistRepository.findById(playlistId)
                .orElseThrow(() -> new NotFoundException("Playlist not found: " + playlistId));

        if (!playlist.getOwner().getId().equals(owner.getId())) {
            throw new ForbiddenException("You do not have access to this playlist");
        }

        return playlist;
    }

    /**
     * Loads a Video entity by ID or throws NotFoundException if it does not exist.
     */
    private Video requireVideo(Long videoId) {
        return videoRepository.findById(videoId)
                .orElseThrow(() -> new NotFoundException("Video not found: " + videoId));
    }
}