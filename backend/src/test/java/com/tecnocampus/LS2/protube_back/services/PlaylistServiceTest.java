/**
 * @file PlaylistServiceTest.java
 * @description Mockito unit test suite for {@link PlaylistService}, covering automatic
 * "Watch later" provisioning and ordering, playlist creation and name validation, ownership
 * and reserved-name protections on rename/delete, idempotent video add/remove operations,
 * and liked-videos pagination and summary behavior.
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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.authentication.BadCredentialsException;

import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Class PlaylistServiceTest
 *
 * Isolates {@link PlaylistService} from database and web layers using mocked repositories.
 */
@ExtendWith(MockitoExtension.class)
class PlaylistServiceTest {

    /** Mocked playlist repository dependency. */
    @Mock
    PlaylistRepository playlistRepository;

    /** Mocked playlist-video association repository dependency. */
    @Mock
    PlaylistVideoRepository playlistVideoRepository;

    /** Mocked user repository dependency. */
    @Mock
    UserRepository userRepository;

    /** Mocked video repository dependency. */
    @Mock
    VideoRepository videoRepository;

    /** Mocked video-like repository dependency. */
    @Mock
    VideoLikeRepository videoLikeRepository;

    /** Service under test. */
    PlaylistService playlistService;

    /** Primary test user owning playlists and videos. */
    private User alice;

    /** Secondary test user used to verify authorization boundaries. */
    private User bob;

    /** Sample video entity used for playlist membership tests. */
    private Video video;

    /** Built-in "Watch later" playlist fixture for Alice. */
    private Playlist watchLater;

    /** Custom playlist fixture ("Favorites") for Alice. */
    private Playlist customList;

    /**
     * Initializes the service under test and standard user, video, and playlist fixtures.
     */
    @BeforeEach
    void setUpFixtures() {
        playlistService = new PlaylistService(
                playlistRepository,
                playlistVideoRepository,
                userRepository,
                videoRepository,
                videoLikeRepository
        );

        alice = new User("alice", "alice@example.com", "pass");
        alice.setId(1L);

        bob = new User("bob", "bob@example.com", "pass");
        bob.setId(2L);

        video = new Video("Demo", "demo.mp4", alice);
        video.setId(10L);

        watchLater = new Playlist(alice, PlaylistService.WATCH_LATER_NAME);
        watchLater.setId(100L);

        customList = new Playlist(alice, "Favorites");
        customList.setId(101L);
    }

    /**
     * Verifies that listing playlists creates "Watch later" when absent, orders it first,
     * and populates counts and video-membership flags accurately.
     */
    @Test
    void getMyPlaylistsCreatesWatchLaterOnFirstUseAndReturnsItFirst() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(playlistRepository.findByOwnerIdAndName(1L, PlaylistService.WATCH_LATER_NAME))
                .thenReturn(Optional.empty());
        when(playlistRepository.findByOwnerIdOrderByCreatedAtAscIdAsc(1L))
                .thenReturn(List.of(customList, watchLater));
        when(playlistVideoRepository.countVideosByPlaylistIds(List.of(101L, 100L)))
                .thenReturn(Collections.singletonList(new Object[]{101L, 3L}));
        when(playlistVideoRepository.findPlaylistIdsContainingVideo(1L, 10L))
                .thenReturn(List.of(100L));

        List<PlaylistSummaryDto> result = playlistService.getMyPlaylists("alice", 10L);

        verify(playlistRepository).insertIfAbsent(
                eq(1L),
                eq(PlaylistService.WATCH_LATER_NAME),
                eq("watch later"),
                any(Instant.class)
        );
        assertThat(result).hasSize(2);
        assertThat(result.get(0).name()).isEqualTo("Watch later");
        assertThat(result.get(0).watchLater()).isTrue();
        assertThat(result.get(0).videoCount()).isZero();
        assertThat(result.get(0).containsVideo()).isTrue();
        assertThat(result.get(1).name()).isEqualTo("Favorites");
        assertThat(result.get(1).watchLater()).isFalse();
        assertThat(result.get(1).videoCount()).isEqualTo(3L);
        assertThat(result.get(1).containsVideo()).isFalse();
    }

    /**
     * Verifies that listing playlists skips inserting "Watch later" when it already exists.
     */
    @Test
    void getMyPlaylistsDoesNotRecreateWatchLaterWhenAlreadyPresent() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(playlistRepository.findByOwnerIdAndName(1L, PlaylistService.WATCH_LATER_NAME))
                .thenReturn(Optional.of(watchLater));
        when(playlistRepository.findByOwnerIdOrderByCreatedAtAscIdAsc(1L))
                .thenReturn(List.of(watchLater));
        when(playlistVideoRepository.countVideosByPlaylistIds(List.of(100L)))
                .thenReturn(List.of());

        List<PlaylistSummaryDto> result = playlistService.getMyPlaylists("alice", null);

        verify(playlistRepository, never()).insertIfAbsent(any(), any(), any(), any());
        assertThat(result).hasSize(1);
        assertThat(result.get(0).containsVideo()).isFalse();
    }

    /**
     * Verifies name validation rules, reserved playlist names, case-insensitive duplicate checks,
     * and creation of a trimmed custom playlist.
     */
    @Test
    void createPlaylistValidatesNameAndRejectsDuplicatesAndReservedName() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));

        // Reject blank, null, overlong, and reserved names
        assertThatThrownBy(() -> playlistService.createPlaylist("alice", "   "))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> playlistService.createPlaylist("alice", null))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> playlistService.createPlaylist("alice", "a".repeat(101)))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> playlistService.createPlaylist("alice", "watch later"))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> playlistService.createPlaylist("alice", "  liked videos  "))
                .isInstanceOf(InvalidRequestException.class);

        // Duplicates are detected ignoring case
        when(playlistRepository.existsByOwnerIdAndNameKey(1L, "favorites")).thenReturn(true);
        assertThatThrownBy(() -> playlistService.createPlaylist("alice", " Favorites "))
                .isInstanceOf(ConflictException.class);
        assertThatThrownBy(() -> playlistService.createPlaylist("alice", "FAVORITES"))
                .isInstanceOf(ConflictException.class);

        // Valid unique playlist name persists and returns summary DTO
        when(playlistRepository.existsByOwnerIdAndNameKey(1L, "study")).thenReturn(false);
        Playlist studyPlaylist = new Playlist(alice, "Study");
        studyPlaylist.setId(102L);
        when(playlistRepository.saveAndFlush(any(Playlist.class))).thenReturn(studyPlaylist);

        PlaylistSummaryDto created = playlistService.createPlaylist("alice", "  Study  ");
        assertThat(created.id()).isEqualTo(102L);
        assertThat(created.name()).isEqualTo("Study");
        assertThat(created.watchLater()).isFalse();
    }

    /**
     * Verifies that fetching playlist details checks existence (404) and ownership (403)
     * before returning videos.
     */
    @Test
    void getPlaylistEnforcesOwnershipAndNotFound() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(userRepository.findByUsername("bob")).thenReturn(Optional.of(bob));
        when(playlistRepository.findById(999L)).thenReturn(Optional.empty());
        when(playlistRepository.findById(101L)).thenReturn(Optional.of(customList));

        assertThatThrownBy(() -> playlistService.getPlaylist("alice", 999L))
                .isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> playlistService.getPlaylist("bob", 101L))
                .isInstanceOf(ForbiddenException.class);

        PlaylistVideoDto videoDto = new PlaylistVideoDto(
                10L,
                "Demo",
                "alice",
                12.0,
                5L,
                "t.webp",
                Instant.parse("2026-11-25T10:00:00Z")
        );
        when(playlistVideoRepository.findVideosInPlaylist(101L)).thenReturn(List.of(videoDto));

        PlaylistDetailDto detail = playlistService.getPlaylist("alice", 101L);
        assertThat(detail.name()).isEqualTo("Favorites");
        assertThat(detail.videos()).containsExactly(videoDto);
    }

    /**
     * Verifies that renaming and deleting enforce ownership, protect "Watch later" from changes,
     * reject reserved or conflicting names, and allow valid updates and deletion.
     */
    @Test
    void renameAndDeleteProtectWatchLaterAndEnforceOwnership() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(userRepository.findByUsername("bob")).thenReturn(Optional.of(bob));
        when(playlistRepository.findById(100L)).thenReturn(Optional.of(watchLater));
        when(playlistRepository.findById(101L)).thenReturn(Optional.of(customList));

        assertThatThrownBy(() -> playlistService.renamePlaylist("bob", 100L, "Hacked"))
                .isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> playlistService.renamePlaylist("alice", 100L, "Renamed"))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> playlistService.deletePlaylist("alice", 100L))
                .isInstanceOf(InvalidRequestException.class);

        assertThatThrownBy(() -> playlistService.renamePlaylist("alice", 101L, "Liked Videos"))
                .isInstanceOf(InvalidRequestException.class);

        when(playlistRepository.existsByOwnerIdAndNameKey(1L, "existing")).thenReturn(true);
        assertThatThrownBy(() -> playlistService.renamePlaylist("alice", 101L, "EXISTING"))
                .isInstanceOf(ConflictException.class);

        when(playlistRepository.existsByOwnerIdAndNameKey(1L, "renamed")).thenReturn(false);
        when(playlistRepository.saveAndFlush(customList)).thenReturn(customList);
        when(playlistVideoRepository.countByPlaylistId(101L)).thenReturn(2L);

        PlaylistSummaryDto renamed = playlistService.renamePlaylist("alice", 101L, " Renamed ");
        assertThat(renamed.name()).isEqualTo("Renamed");
        assertThat(renamed.videoCount()).isEqualTo(2L);

        playlistService.deletePlaylist("alice", 101L);
        verify(playlistRepository).delete(customList);
    }

    /**
     * Verifies that adding and removing videos validate video existence, use insert-if-absent
     * idempotently when adding duplicates, and update video counts.
     */
    @Test
    void addAndRemoveVideoAreIdempotentAndValidateEntities() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(playlistRepository.findById(101L)).thenReturn(Optional.of(customList));
        when(videoRepository.findById(10L)).thenReturn(Optional.of(video));
        when(videoRepository.findById(404L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> playlistService.addVideo("alice", 101L, 404L))
                .isInstanceOf(NotFoundException.class);

        // Both adds go through insert-if-absent: the second one inserts nothing
        when(playlistVideoRepository.insertIfAbsent(eq(101L), eq(10L), any(Instant.class))).thenReturn(1, 0);
        when(playlistVideoRepository.countByPlaylistId(101L)).thenReturn(1L);

        PlaylistSummaryDto firstAdd = playlistService.addVideo("alice", 101L, 10L);
        PlaylistSummaryDto secondAdd = playlistService.addVideo("alice", 101L, 10L);
        verify(playlistVideoRepository, times(2)).insertIfAbsent(eq(101L), eq(10L), any(Instant.class));
        assertThat(firstAdd.containsVideo()).isTrue();
        assertThat(secondAdd.videoCount()).isEqualTo(1L);

        when(playlistVideoRepository.countByPlaylistId(101L)).thenReturn(0L);
        PlaylistSummaryDto removed = playlistService.removeVideo("alice", 101L, 10L);
        verify(playlistVideoRepository).deleteByPlaylistIdAndVideoId(101L, 10L);
        assertThat(removed.containsVideo()).isFalse();
        assertThat(removed.videoCount()).isZero();
    }

    /**
     * Verifies that changing only the letter casing of a playlist's own name is permitted
     * without triggering a duplicate-name conflict check.
     */
    @Test
    void renamingAPlaylistToADifferentCaseOfItsOwnNameIsAllowed() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(playlistRepository.findById(101L)).thenReturn(Optional.of(customList));
        when(playlistRepository.saveAndFlush(customList)).thenReturn(customList);

        PlaylistSummaryDto renamed = playlistService.renamePlaylist("alice", 101L, "FAVORITES");

        assertThat(renamed.name()).isEqualTo("FAVORITES");
        assertThat(customList.getNameKey()).isEqualTo("favorites");
        verify(playlistRepository, never()).existsByOwnerIdAndNameKey(any(), any());
    }

    /**
     * Verifies that missing, blank, or unknown usernames throw {@link BadCredentialsException}.
     */
    @Test
    void requireUserRejectsBlankOrMissingUser() {
        assertThatThrownBy(() -> playlistService.getMyPlaylists(null, null))
                .isInstanceOf(BadCredentialsException.class);
        assertThatThrownBy(() -> playlistService.getMyPlaylists("   ", null))
                .isInstanceOf(BadCredentialsException.class);

        when(userRepository.findByUsername("ghost")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> playlistService.getMyPlaylists("ghost", null))
                .isInstanceOf(BadCredentialsException.class);
    }

    /**
     * Verifies pagination parameter validation and paginated mapping for liked videos.
     */
    @Test
    void getLikedVideosReturnsPagedDtosAndValidatesPageAndUser() {
        assertThatThrownBy(() -> playlistService.getLikedVideos("alice", -1, 12))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> playlistService.getLikedVideos("alice", 0, 0))
                .isInstanceOf(InvalidRequestException.class);

        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        PlaylistVideoDto likedDto = new PlaylistVideoDto(
                10L,
                "Demo",
                "alice",
                12.0,
                5L,
                "t.webp",
                Instant.parse("2026-11-25T10:00:00Z")
        );
        PageRequest expectedPageRequest = PageRequest.of(0, 12);
        when(videoLikeRepository.findLikedVideosByUserId(1L, expectedPageRequest))
                .thenReturn(new PageImpl<>(List.of(likedDto), expectedPageRequest, 1));

        PageDto<PlaylistVideoDto> page = playlistService.getLikedVideos("alice", 0, 12);
        assertThat(page.content()).containsExactly(likedDto);
        assertThat(page.totalElements()).isEqualTo(1);
    }

    /**
     * Verifies liked-videos summary across empty, null-thumbnail, and populated-thumbnail states.
     */
    @Test
    void getLikedVideosSummaryReturnsCountAndNewestThumbnailOrNull() {
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(videoLikeRepository.countByUserId(1L)).thenReturn(0L);

        LikedVideosSummaryDto emptySummary = playlistService.getLikedVideosSummary("alice");
        assertThat(emptySummary.videoCount()).isZero();
        assertThat(emptySummary.thumbnail()).isNull();
        verify(videoLikeRepository, never()).findLatestLikedThumbnailsByUserId(any(), any());

        when(videoLikeRepository.countByUserId(1L)).thenReturn(3L);
        when(videoLikeRepository.findLatestLikedThumbnailsByUserId(1L, PageRequest.of(0, 1)))
                .thenReturn(Collections.singletonList(null));
        LikedVideosSummaryDto noThumbSummary = playlistService.getLikedVideosSummary("alice");
        assertThat(noThumbSummary.videoCount()).isEqualTo(3L);
        assertThat(noThumbSummary.thumbnail()).isNull();

        when(videoLikeRepository.findLatestLikedThumbnailsByUserId(1L, PageRequest.of(0, 1)))
                .thenReturn(List.of("10.webp"));
        LikedVideosSummaryDto withThumbSummary = playlistService.getLikedVideosSummary("alice");
        assertThat(withThumbSummary.videoCount()).isEqualTo(3L);
        assertThat(withThumbSummary.thumbnail()).isEqualTo("10.webp");
    }
}