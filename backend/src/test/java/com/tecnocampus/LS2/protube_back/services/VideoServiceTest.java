package com.tecnocampus.LS2.protube_back.services;

import com.tecnocampus.LS2.protube_back.domain.User;
import com.tecnocampus.LS2.protube_back.domain.Video;
import com.tecnocampus.LS2.protube_back.domain.VideoLike;
import com.tecnocampus.LS2.protube_back.domain.VideoView;
import com.tecnocampus.LS2.protube_back.dto.CategoryCountDto;
import com.tecnocampus.LS2.protube_back.dto.PageDto;
import com.tecnocampus.LS2.protube_back.dto.VideoDetailDto;
import com.tecnocampus.LS2.protube_back.dto.VideoLikeDto;
import com.tecnocampus.LS2.protube_back.dto.VideoSummaryDto;
import com.tecnocampus.LS2.protube_back.dto.VideoUpdateRequestDto;
import com.tecnocampus.LS2.protube_back.exception.ForbiddenException;
import com.tecnocampus.LS2.protube_back.exception.InvalidRequestException;
import com.tecnocampus.LS2.protube_back.exception.NotFoundException;
import com.tecnocampus.LS2.protube_back.repository.CommentRepository;
import com.tecnocampus.LS2.protube_back.repository.UserRepository;
import com.tecnocampus.LS2.protube_back.repository.VideoLikeRepository;
import com.tecnocampus.LS2.protube_back.repository.VideoRepository;
import com.tecnocampus.LS2.protube_back.repository.VideoViewRepository;
import com.tecnocampus.LS2.protube_back.security.UserPrincipal;
import com.tecnocampus.LS2.protube_back.TestImages;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VideoServiceTest {

    @Mock
    VideoRepository videoRepository;

    @Mock
    CommentRepository commentRepository;

    @Mock
    VideoViewRepository videoViewRepository;

    @Mock
    VideoLikeRepository videoLikeRepository;

    @Mock
    UserRepository userRepository;

    VideoService videoService;

    @BeforeEach
    void setUp() {
        videoService = new VideoService(
                videoRepository,
                commentRepository,
                videoViewRepository,
                videoLikeRepository,
                userRepository,
                null,
                "target/test-store/"
        );
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void getVideosMapsEntitiesToSummaries() {
        User author = new User("channel", "c@example.com", "!");
        Video video = new Video("Cats", "desc", "42.mp4", "42.webp", 30.5, 1920, 1080, author);
        video.setId(7L);
        video.setViewCount(1200L);
        when(videoRepository.findAllBy(any(Pageable.class)))
                .thenAnswer(inv -> new PageImpl<>(List.of(video), inv.getArgument(0), 6));

        PageDto<VideoSummaryDto> result = videoService.getVideos(1, 5);

        assertThat(result.content()).containsExactly(
                new VideoSummaryDto(7L, "Cats", "channel", 30.5, 1200L, "42.webp"));
        assertThat(result.page()).isEqualTo(1);
        assertThat(result.size()).isEqualTo(5);
        assertThat(result.totalElements()).isEqualTo(6);
        assertThat(result.totalPages()).isEqualTo(2);
        assertThat(result.last()).isTrue();
    }

    @Test
    void getVideosSortsNewestFirst() {
        when(videoRepository.findAllBy(any(Pageable.class))).thenReturn(new PageImpl<>(List.of()));

        videoService.getVideos(0, 12);

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(videoRepository).findAllBy(captor.capture());
        assertThat(captor.getValue()).isEqualTo(
                PageRequest.of(0, 12, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"))));
    }

    @Test
    void getVideosSortsOldestFirst() {
        when(videoRepository.findAllBy(any(Pageable.class))).thenReturn(new PageImpl<>(List.of()));

        videoService.getVideos(0, 12, null, "oldest");

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(videoRepository).findAllBy(captor.capture());
        assertThat(captor.getValue()).isEqualTo(
                PageRequest.of(0, 12, Sort.by(Sort.Order.asc("createdAt"), Sort.Order.asc("id"))));
    }

    @Test
    void getVideosSortsViewsFirst() {
        when(videoRepository.findAllBy(any(Pageable.class))).thenReturn(new PageImpl<>(List.of()));

        videoService.getVideos(0, 12, null, "views");

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(videoRepository).findAllBy(captor.capture());
        assertThat(captor.getValue()).isEqualTo(
                PageRequest.of(0, 12, Sort.by(Sort.Order.desc("viewCount"), Sort.Order.desc("id"))));
    }

    @Test
    void getVideosSortsLikesFirst() {
        when(videoRepository.findAllBy(any(Pageable.class))).thenReturn(new PageImpl<>(List.of()));

        videoService.getVideos(0, 12, null, "likes");

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(videoRepository).findAllBy(captor.capture());
        assertThat(captor.getValue()).isEqualTo(
                PageRequest.of(0, 12, Sort.by(Sort.Order.desc("likeCount"), Sort.Order.desc("id"))));
    }

    @Test
    void getVideosRejectsUnknownSort() {
        assertThatThrownBy(() -> videoService.getVideos(0, 12, null, "invalid"))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("Unknown sort: invalid");
        verifyNoInteractions(videoRepository);
    }

    @Test
    void getVideosFiltersByCategoryIgnoreCase() {
        User author = new User("channel", "c@example.com", "!");
        Video video = new Video("Music Video", "desc", "1.mp4", "1.webp", 180.0, 1920, 1080, author);
        video.setId(10L);
        when(videoRepository.findByCategoryIgnoreCase(eq("music"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(video), PageRequest.of(0, 12), 1));

        PageDto<VideoSummaryDto> result = videoService.getVideos(0, 12, "  music  ", "newest");

        assertThat(result.content()).hasSize(1);
        assertThat(result.content().get(0).id()).isEqualTo(10L);
        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(videoRepository).findByCategoryIgnoreCase(eq("music"), captor.capture());
        assertThat(captor.getValue().getSort()).isEqualTo(
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
    }

    @Test
    void getCategoriesMapsRepositoryCounts() {
        List<Object[]> rawCounts = new ArrayList<>();
        rawCounts.add(new Object[]{"Gaming", 10L});
        rawCounts.add(new Object[]{"Music", 5L});
        when(videoRepository.findCategoryCounts()).thenReturn(rawCounts);

        List<CategoryCountDto> categories = videoService.getCategories();

        assertThat(categories).containsExactly(
                new CategoryCountDto("Gaming", 10L),
                new CategoryCountDto("Music", 5L)
        );
        verify(videoRepository).findCategoryCounts();
    }

    @Test
    void getVideosRejectsNegativePage() {
        assertThatThrownBy(() -> videoService.getVideos(-1, 12))
                .isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(videoRepository);
    }

    @Test
    void getVideosRejectsInvalidSize() {
        assertThatThrownBy(() -> videoService.getVideos(0, 0))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> videoService.getVideos(0, VideoService.MAX_PAGE_SIZE + 1))
                .isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(videoRepository);
    }

    @Test
    void searchVideosPassesEscapedPatternAndUnsortedPageAndMapsResults() {
        Video video = new Video("Cats", "desc", "42.mp4", "42.webp", 30.5, 1920, 1080,
                new User("channel", "c@example.com", "!"));
        video.setId(7L);
        video.setViewCount(5L);
        when(videoRepository.search("%cat%", "cat%", "% cat%", PageRequest.of(1, 5)))
                .thenReturn(new PageImpl<>(List.of(video), PageRequest.of(1, 5), 6));

        PageDto<VideoSummaryDto> result = videoService.searchVideos("  CAT ", 1, 5);

        assertThat(result.content()).containsExactly(new VideoSummaryDto(7L, "Cats", "channel", 30.5, 5L, "42.webp"));
        assertThat(result.totalElements()).isEqualTo(6);
    }

    @Test
    void searchVideosReturnsEmptyPageWhenNothingMatches() {
        when(videoRepository.search("%zzz%", "zzz%", "% zzz%", PageRequest.of(0, 12))).thenReturn(Page.empty(PageRequest.of(0, 12)));

        PageDto<VideoSummaryDto> result = videoService.searchVideos("zzz", 0, 12);

        assertThat(result.content()).isEmpty();
        assertThat(result.totalElements()).isZero();
    }

    @Test
    void searchVideosWithBlankQueryReturnsTheWholeCatalog() {
        when(videoRepository.findAllBy(any(Pageable.class))).thenReturn(new PageImpl<>(List.of()));

        videoService.searchVideos("   ", 0, 12);
        videoService.searchVideos(null, 0, 12);

        verify(videoRepository, times(2)).findAllBy(
                PageRequest.of(0, 12, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"))));
        verify(videoRepository, never()).search(any(), any(), any(), any());
    }

    @Test
    void searchVideosRejectsInvalidPagination() {
        assertThatThrownBy(() -> videoService.searchVideos("cat", -1, 12))
                .isInstanceOf(InvalidRequestException.class);
        assertThatThrownBy(() -> videoService.searchVideos("", 0, 0))
                .isInstanceOf(InvalidRequestException.class);
        verifyNoInteractions(videoRepository);
    }

    @Test
    void searchVideosEscapesWildcardsInEveryPattern() {
        when(videoRepository.search(any(), any(), any(), any())).thenReturn(Page.empty(PageRequest.of(0, 12)));

        videoService.searchVideos(" 50%_Off\\ ", 0, 12);

        verify(videoRepository).search("%50\\%\\_off\\\\%", "50\\%\\_off\\\\%", "% 50\\%\\_off\\\\%",
                PageRequest.of(0, 12));
    }

    @Test
    void toLikePatternEscapesWildcards() {
        assertThat(VideoService.toLikePattern("50%_off\\")).isEqualTo("%50\\%\\_off\\\\%");
    }

    @Test
    void getVideoReturnsVideoDetailDtoWhenFound() {
        User author = new User("alice", "alice@example.com", "password");
        Video video = new Video("Funny cats", "Cute pets", "42.mp4", "42.webp", 12.0, 1920, 1080, author);
        video.setId(42L);
        video.setViewCount(100L);
        video.setLikeCount(20L);
        video.setTags(new ArrayList<>(List.of("cats", "funny")));
        video.setCategories(new ArrayList<>(List.of("Animals")));

        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(commentRepository.countByVideoId(42L)).thenReturn(5L);

        VideoDetailDto result = videoService.getVideo(42L);

        assertThat(result.id()).isEqualTo(42L);
        assertThat(result.title()).isEqualTo("Funny cats");
        assertThat(result.description()).isEqualTo("Cute pets");
        assertThat(result.author()).isEqualTo("alice");
        assertThat(result.tags()).containsExactly("cats", "funny");
        assertThat(result.categories()).containsExactly("Animals");
        assertThat(result.views()).isEqualTo(100L);
        assertThat(result.likes()).isEqualTo(20L);
        assertThat(result.commentCount()).isEqualTo(5L);
        assertThat(result.videoUrl()).isEqualTo("42.mp4");
        assertThat(result.thumbnailUrl()).isEqualTo("42.webp");
        assertThat(result.likedByMe()).isFalse();
    }

    @Test
    void getVideoReturnsLikedByMeTrueWhenUserLiked() {
        User author = new User("alice", "alice@example.com", "password");
        Video video = new Video("Funny cats", "Cute pets", "42.mp4", "42.webp", 12.0, 1920, 1080, author);
        video.setId(42L);

        User liker = new User("liker", "liker@example.com", "password");
        liker.setId(99L);

        UserPrincipal principal = UserPrincipal.fromUser(liker);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        when(userRepository.findById(99L)).thenReturn(Optional.of(liker));
        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(commentRepository.countByVideoId(42L)).thenReturn(0L);
        when(videoLikeRepository.existsByVideoIdAndUserId(42L, 99L)).thenReturn(true);

        VideoDetailDto result = videoService.getVideo(42L);

        assertThat(result.likedByMe()).isTrue();
    }

    @Test
    void getVideoReturnsLikedByMeFalseWhenUserNotLiked() {
        User author = new User("alice", "alice@example.com", "password");
        Video video = new Video("Funny cats", "Cute pets", "42.mp4", "42.webp", 12.0, 1920, 1080, author);
        video.setId(42L);

        User visitor = new User("visitor", "visitor@example.com", "password");
        visitor.setId(100L);

        UserPrincipal principal = UserPrincipal.fromUser(visitor);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        when(userRepository.findById(100L)).thenReturn(Optional.of(visitor));
        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(commentRepository.countByVideoId(42L)).thenReturn(0L);
        when(videoLikeRepository.existsByVideoIdAndUserId(42L, 100L)).thenReturn(false);

        VideoDetailDto result = videoService.getVideo(42L);

        assertThat(result.likedByMe()).isFalse();
    }

    @Test
    void getVideoThrowsNotFoundExceptionWhenNotFound() {
        when(videoRepository.findById(999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> videoService.getVideo(999L))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("999");
    }

    @Test
    void getVideoThrowsInvalidRequestExceptionWhenIdIsNull() {
        assertThatThrownBy(() -> videoService.getVideo(null))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void registerViewIncrementsViewCountAndSavesVideoViewAnonymous() {
        Video video = new Video("Cats", "42.mp4", new User("u", "u@e.com", "p"));
        video.setId(42L);
        video.setViewCount(10L);

        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));

        videoService.registerView(42L);

        assertThat(video.getViewCount()).isEqualTo(11L);
        verify(videoRepository).save(video);

        ArgumentCaptor<VideoView> viewCaptor = ArgumentCaptor.forClass(VideoView.class);
        verify(videoViewRepository).save(viewCaptor.capture());
        assertThat(viewCaptor.getValue().getVideo()).isEqualTo(video);
        assertThat(viewCaptor.getValue().getViewer()).isNull();
    }

    @Test
    void registerViewIncrementsViewCountAndSavesVideoViewWithUser() {
        Video video = new Video("Cats", "42.mp4", new User("u", "u@e.com", "p"));
        video.setId(42L);
        video.setViewCount(10L);

        User viewer = new User("viewerUser", "viewer@e.com", "p");
        viewer.setId(99L);
        UserPrincipal principal = UserPrincipal.fromUser(viewer);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(userRepository.findById(99L)).thenReturn(Optional.of(viewer));

        videoService.registerView(42L);

        assertThat(video.getViewCount()).isEqualTo(11L);
        verify(videoRepository).save(video);

        ArgumentCaptor<VideoView> viewCaptor = ArgumentCaptor.forClass(VideoView.class);
        verify(videoViewRepository).save(viewCaptor.capture());
        assertThat(viewCaptor.getValue().getVideo()).isEqualTo(video);
        assertThat(viewCaptor.getValue().getViewer()).isEqualTo(viewer);
    }

    @Test
    void registerViewIgnoresDuplicateViewFromSameUserInsideWindow() {
        Video video = new Video("Cats", "42.mp4", new User("u", "u@e.com", "p"));
        video.setId(42L);
        video.setViewCount(10L);

        User viewer = new User("viewerUser", "viewer@e.com", "p");
        viewer.setId(99L);
        UserPrincipal principal = UserPrincipal.fromUser(viewer);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        Instant t0 = Instant.parse("2026-11-20T10:00:00Z");
        Clock fixedClock = Clock.fixed(t0, ZoneOffset.UTC);
        VideoService serviceWithClock = new VideoService(
                videoRepository, commentRepository, videoViewRepository, videoLikeRepository, userRepository,
                "target/test-store/", 30L, fixedClock
        );

        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(userRepository.findById(99L)).thenReturn(Optional.of(viewer));
        when(videoViewRepository.existsByVideoIdAndViewerIdAndViewedAtGreaterThanEqual(42L, 99L, t0.minus(Duration.ofMinutes(30))))
                .thenReturn(true);

        serviceWithClock.registerView(42L);

        assertThat(video.getViewCount()).isEqualTo(10L);
        verify(videoViewRepository, never()).save(any());
        verify(videoRepository, never()).save(any());
    }

    @Test
    void registerViewAllowsSecondViewFromSameUserOutsideWindow() {
        Video video = new Video("Cats", "42.mp4", new User("u", "u@e.com", "p"));
        video.setId(42L);
        video.setViewCount(10L);

        User viewer = new User("viewerUser", "viewer@e.com", "p");
        viewer.setId(99L);
        UserPrincipal principal = UserPrincipal.fromUser(viewer);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        Instant t1 = Instant.parse("2026-11-20T10:31:00Z");
        Clock fixedClock = Clock.fixed(t1, ZoneOffset.UTC);
        VideoService serviceWithClock = new VideoService(
                videoRepository, commentRepository, videoViewRepository, videoLikeRepository, userRepository,
                "target/test-store/", 30L, fixedClock
        );

        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(userRepository.findById(99L)).thenReturn(Optional.of(viewer));
        when(videoViewRepository.existsByVideoIdAndViewerIdAndViewedAtGreaterThanEqual(42L, 99L, t1.minus(Duration.ofMinutes(30))))
                .thenReturn(false);

        serviceWithClock.registerView(42L);

        assertThat(video.getViewCount()).isEqualTo(11L);
        verify(videoViewRepository).save(any(VideoView.class));
        verify(videoRepository).save(video);
    }

    @Test
    void registerViewAllowsDifferentUsersInsideWindow() {
        Video video = new Video("Cats", "42.mp4", new User("u", "u@e.com", "p"));
        video.setId(42L);
        video.setViewCount(10L);

        User viewerB = new User("userB", "b@e.com", "p");
        viewerB.setId(100L);
        UserPrincipal principal = UserPrincipal.fromUser(viewerB);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        Instant t0 = Instant.parse("2026-11-20T10:10:00Z");
        Clock fixedClock = Clock.fixed(t0, ZoneOffset.UTC);
        VideoService serviceWithClock = new VideoService(
                videoRepository, commentRepository, videoViewRepository, videoLikeRepository, userRepository,
                "target/test-store/", 30L, fixedClock
        );

        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(userRepository.findById(100L)).thenReturn(Optional.of(viewerB));
        when(videoViewRepository.existsByVideoIdAndViewerIdAndViewedAtGreaterThanEqual(42L, 100L, t0.minus(Duration.ofMinutes(30))))
                .thenReturn(false);

        serviceWithClock.registerView(42L);

        assertThat(video.getViewCount()).isEqualTo(11L);
        verify(videoViewRepository).save(any(VideoView.class));
        verify(videoRepository).save(video);
    }

    @Test
    void registerViewThrowsNotFoundExceptionWhenNotFound() {
        when(videoRepository.findById(999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> videoService.registerView(999L))
                .isInstanceOf(NotFoundException.class)
                .hasMessageContaining("999");
    }

    @Test
    void registerViewThrowsInvalidRequestExceptionWhenIdIsNull() {
        assertThatThrownBy(() -> videoService.registerView(null))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void uploadVideoStoresFileAndPersistsEntity(@TempDir Path tempDir) throws IOException {
        VideoService customService = new VideoService(
                videoRepository, commentRepository, videoViewRepository, userRepository, tempDir.toString()
        );

        User alice = new User("alice", "alice@example.com", "pass");
        alice.setId(1L);
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));

        when(videoRepository.save(any(Video.class))).thenAnswer(inv -> {
            Video v = inv.getArgument(0);
            v.setId(50L);
            return v;
        });

        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "mp4 dummy content".getBytes());
        MockMultipartFile thumb = new MockMultipartFile("thumbnail", "thumb.jpg", "image/jpeg", TestImages.jpeg());

        VideoDetailDto result = customService.uploadVideo(
                file, "Spring Boot", "Great tutorial", List.of("java", "spring"), List.of("Education"), thumb, "alice"
        );

        assertThat(result.id()).isEqualTo(50L);
        assertThat(result.title()).isEqualTo("Spring Boot");
        assertThat(result.author()).isEqualTo("alice");
        assertThat(result.tags()).containsExactly("java", "spring");
        assertThat(result.categories()).containsExactly("Education");
        assertThat(result.videoUrl()).endsWith(".mp4");
        assertThat(result.thumbnailUrl()).endsWith(".jpg");

        Path storedVideo = tempDir.resolve(result.videoUrl());
        Path storedThumb = tempDir.resolve(result.thumbnailUrl());
        assertThat(Files.exists(storedVideo)).isTrue();
        assertThat(Files.exists(storedThumb)).isTrue();
        assertThat(Files.readAllBytes(storedVideo)).isEqualTo("mp4 dummy content".getBytes());
        assertThat(Files.readAllBytes(storedThumb)).isEqualTo(TestImages.jpeg());
    }

    @Test
    void uploadVideoCleansUpMovedFileWhenDatabaseSaveFails(@TempDir Path tempDir) {
        VideoService customService = new VideoService(
                videoRepository, commentRepository, videoViewRepository, userRepository, tempDir.toString()
        );

        User alice = new User("alice", "alice@example.com", "pass");
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(videoRepository.save(any(Video.class))).thenThrow(new RuntimeException("Database error"));

        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "mp4 dummy content".getBytes());

        assertThatThrownBy(() -> customService.uploadVideo(
                file, "Spring Boot", "Great tutorial", List.of(), List.of(), null, "alice"
        )).isInstanceOf(RuntimeException.class).hasMessageContaining("Database error");

        try (var stream = Files.list(tempDir)) {
            assertThat(stream.toList()).isEmpty();
        } catch (IOException e) {
            throw new RuntimeException(e);
        }
    }

    @Test
    void uploadVideoFailsWhenUserNotFound() {
        when(userRepository.findByUsername("unknown")).thenReturn(Optional.empty());
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "content".getBytes());

        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "Title", "Desc", List.of(), List.of(), null, "unknown"
        )).isInstanceOf(BadCredentialsException.class);
    }

    @Test
    void uploadVideoFailsWhenUsernameBlank() {
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "content".getBytes());

        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "Title", "Desc", List.of(), List.of(), null, ""
        )).isInstanceOf(BadCredentialsException.class);
    }

    @Test
    void uploadVideoFailsWhenFileEmpty() {
        User alice = new User("alice", "alice@example.com", "pass");
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", new byte[0]);

        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "Title", "Desc", List.of(), List.of(), null, "alice"
        )).isInstanceOf(InvalidRequestException.class).hasMessageContaining("file is required");
    }

    @Test
    void uploadVideoFailsWhenWrongContentType() {
        User alice = new User("alice", "alice@example.com", "pass");
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "text/plain", "content".getBytes());

        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "Title", "Desc", List.of(), List.of(), null, "alice"
        )).isInstanceOf(InvalidRequestException.class).hasMessageContaining("Only video/mp4");
    }

    @Test
    void uploadVideoFailsWhenWrongExtension() {
        User alice = new User("alice", "alice@example.com", "pass");
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        MockMultipartFile file = new MockMultipartFile("file", "clip.avi", "video/mp4", "content".getBytes());

        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "Title", "Desc", List.of(), List.of(), null, "alice"
        )).isInstanceOf(InvalidRequestException.class).hasMessageContaining("Only video/mp4");
    }

    @Test
    void uploadVideoFailsWhenTitleMissing() {
        User alice = new User("alice", "alice@example.com", "pass");
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "content".getBytes());

        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "", "Desc", List.of(), List.of(), null, "alice"
        )).isInstanceOf(InvalidRequestException.class).hasMessageContaining("Title is required");
    }

    @Test
    void uploadVideoFailsWhenTitleTooLong() {
        User alice = new User("alice", "alice@example.com", "pass");
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "content".getBytes());

        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "A".repeat(256), "Desc", List.of(), List.of(), null, "alice"
        )).isInstanceOf(InvalidRequestException.class).hasMessageContaining("must not exceed 255");
    }

    @Test
    void uploadVideoFailsWhenDescriptionMissing() {
        User alice = new User("alice", "alice@example.com", "pass");
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "content".getBytes());

        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "Title", "   ", List.of(), List.of(), null, "alice"
        )).isInstanceOf(InvalidRequestException.class).hasMessageContaining("Description is required");
    }

    @Test
    void uploadVideoFailsWhenThumbnailInvalidType() {
        User alice = new User("alice", "alice@example.com", "pass");
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "content".getBytes());
        MockMultipartFile thumb = new MockMultipartFile("thumbnail", "bad.txt", "text/plain", "bad".getBytes());

        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "Title", "Desc", List.of(), List.of(), thumb, "alice"
        )).isInstanceOf(InvalidRequestException.class).hasMessageContaining("Thumbnail must be a PNG, JPG or WEBP");
    }

    @Test
    void uploadVideoRejectsSvgThumbnail() {
        User alice = new User("alice", "alice@example.com", "pass");
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "content".getBytes());
        MockMultipartFile svg = new MockMultipartFile(
                "thumbnail", "evil.svg", "image/svg+xml", "<svg><script>alert(1)</script></svg>".getBytes());

        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "Title", "Desc", List.of(), List.of(), svg, "alice"
        )).isInstanceOf(InvalidRequestException.class).hasMessageContaining("Thumbnail must be a PNG, JPG or WEBP");
        verifyNoInteractions(videoRepository);
    }

    @Test
    void uploadVideoTakesThumbnailExtensionFromContentTypeNotFileName(@TempDir Path tempDir) {
        VideoService customService = new VideoService(
                videoRepository, commentRepository, videoViewRepository, userRepository, tempDir.toString()
        );
        User alice = new User("alice", "alice@example.com", "pass");
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(videoRepository.save(any(Video.class))).thenAnswer(inv -> inv.getArgument(0));
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "content".getBytes());
        MockMultipartFile thumb = new MockMultipartFile("thumbnail", "cover.svg", "image/png", TestImages.png());

        VideoDetailDto result = customService.uploadVideo(file, "Title", "Desc", List.of(), List.of(), thumb, "alice");

        assertThat(result.thumbnailUrl()).endsWith(".png");
    }

    @Test
    void uploadVideoRejectsThumbnailWhoseBytesAreNotAnImage() {
        User alice = new User("alice", "alice@example.com", "pass");
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "content".getBytes());
        MockMultipartFile fake = new MockMultipartFile("thumbnail", "cover.png", "image/png", "just text".getBytes());

        assertThatThrownBy(() -> videoService.uploadVideo(file, "Title", "Desc", List.of(), List.of(), fake, "alice"))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("not a valid PNG, JPG or WEBP image");
        verify(videoRepository, never()).save(any());
    }

    @Test
    void uploadVideoAppliesTheSameTagLimitsAsTheEditor() {
        User alice = new User("alice", "alice@example.com", "pass");
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "content".getBytes());
        List<String> tooManyTags = new ArrayList<>();
        for (int i = 0; i <= VideoService.MAX_TAGS; i++) {
            tooManyTags.add("tag" + i);
        }

        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "Title", "Desc", List.of(String.join(",", tooManyTags)), List.of(), null, "alice"
        )).isInstanceOf(InvalidRequestException.class).hasMessageContaining("at most 20 tags");
        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "Title", "Desc", List.of("x".repeat(VideoService.MAX_TAG_LENGTH + 1)), List.of(), null, "alice"
        )).isInstanceOf(InvalidRequestException.class).hasMessageContaining("must not exceed 50 characters");
        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "Title", "Desc", List.of(), List.of("a,b,c,d,e,f"), null, "alice"
        )).isInstanceOf(InvalidRequestException.class).hasMessageContaining("at most 5 categories");
        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "Title", "x".repeat(VideoService.MAX_DESCRIPTION_LENGTH + 1), List.of(), List.of(), null, "alice"
        )).isInstanceOf(InvalidRequestException.class).hasMessageContaining("Description must not exceed 5000");
        verifyNoInteractions(videoRepository);
    }

    @Test
    void uploadVideoDropsCaseInsensitiveDuplicateTags(@TempDir Path tempDir) {
        VideoService customService = new VideoService(
                videoRepository, commentRepository, videoViewRepository, userRepository, tempDir.toString()
        );
        User alice = new User("alice", "alice@example.com", "pass");
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        when(videoRepository.save(any(Video.class))).thenAnswer(inv -> inv.getArgument(0));
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "content".getBytes());

        VideoDetailDto result = customService.uploadVideo(
                file, "Title", "Desc", List.of(" Java, java ,Spring,", "JAVA"), List.of(), null, "alice");

        assertThat(result.tags()).containsExactly("Java", "Spring");
    }

    @Test
    void uploadVideoFailsWhenFileTooLarge() {
        User alice = new User("alice", "alice@example.com", "pass");
        when(userRepository.findByUsername("alice")).thenReturn(Optional.of(alice));
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", new byte[10]) {
            @Override
            public long getSize() {
                return VideoService.MAX_FILE_SIZE + 1;
            }
        };

        assertThatThrownBy(() -> videoService.uploadVideo(
                file, "Title", "Desc", List.of(), List.of(), null, "alice"
        )).isInstanceOf(MaxUploadSizeExceededException.class);
    }

    private static Video ownedVideo() {
        User owner = new User("alice", "alice@example.com", "!");
        Video video = new Video("Old title", "Old description", "42.mp4", "42.webp", 30.0, 1920, 1080, owner);
        video.setId(42L);
        video.setTags(new ArrayList<>(List.of("old")));
        video.setCategories(new ArrayList<>(List.of("Music")));
        return video;
    }

    @Test
    void updateVideoReplacesMetadataForOwner() {
        Video video = ownedVideo();
        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(videoRepository.save(video)).thenReturn(video);
        when(commentRepository.countByVideoId(42L)).thenReturn(3L);

        VideoDetailDto result = videoService.updateVideo(42L, new VideoUpdateRequestDto(
                "  New title ", " New description ", List.of(" cats ", "Funny"), List.of("Pets")), "alice");

        assertThat(result.title()).isEqualTo("New title");
        assertThat(result.description()).isEqualTo("New description");
        assertThat(result.tags()).containsExactly("cats", "Funny");
        assertThat(result.categories()).containsExactly("Pets");
        assertThat(result.commentCount()).isEqualTo(3L);
        assertThat(video.getTitle()).isEqualTo("New title");
        assertThat(video.getTags()).containsExactly("cats", "Funny");
        verify(videoRepository).save(video);
    }

    @Test
    void updateVideoAllowsClearingTagsAndCategories() {
        Video video = ownedVideo();
        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(videoRepository.save(video)).thenReturn(video);

        VideoDetailDto result = videoService.updateVideo(
                42L, new VideoUpdateRequestDto("t", "d", List.of(), List.of()), "alice");

        assertThat(result.tags()).isEmpty();
        assertThat(result.categories()).isEmpty();
    }

    @Test
    void updateVideoRejectsAnotherUser() {
        Video video = ownedVideo();
        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));

        assertThatThrownBy(() -> videoService.updateVideo(
                42L, new VideoUpdateRequestDto("t", "d", List.of(), List.of()), "mallory"))
                .isInstanceOf(ForbiddenException.class);

        assertThat(video.getTitle()).isEqualTo("Old title");
        verify(videoRepository, never()).save(any());
    }

    @Test
    void updateVideoThrowsNotFoundForUnknownVideo() {
        when(videoRepository.findById(999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> videoService.updateVideo(
                999L, new VideoUpdateRequestDto("t", "d", List.of(), List.of()), "alice"))
                .isInstanceOf(NotFoundException.class)
                .hasMessage("Video not found with id 999");
    }

    @Test
    void updateVideoRequiresAuthenticatedUser() {
        assertThatThrownBy(() -> videoService.updateVideo(
                42L, new VideoUpdateRequestDto("t", "d", List.of(), List.of()), null))
                .isInstanceOf(BadCredentialsException.class);
        verifyNoInteractions(videoRepository);
    }

    @Test
    void updateVideoRejectsNullId() {
        assertThatThrownBy(() -> videoService.updateVideo(
                null, new VideoUpdateRequestDto("t", "d", List.of(), List.of()), "alice"))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void normalizeLabelsTrimsAndDropsCaseInsensitiveDuplicates() {
        assertThat(VideoService.normalizeLabels(List.of(" Cats", "cats ", "Dogs", "CATS")))
                .containsExactly("Cats", "Dogs");
    }

    @Test
    void likeVideoRejectsNullId() {
        assertThatThrownBy(() -> videoService.likeVideo(null))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void likeVideoThrowsNotFoundWhenVideoDoesNotExist() {
        when(videoRepository.findById(999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> videoService.likeVideo(999L))
                .isInstanceOf(NotFoundException.class)
                .hasMessage("Video not found with id 999");
    }

    @Test
    void likeVideoThrowsBadCredentialsWhenAnonymous() {
        Video video = new Video();
        video.setId(42L);
        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));

        assertThatThrownBy(() -> videoService.likeVideo(42L))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Authentication required");
    }

    @Test
    void likeVideoIncrementsCountAndSavesLike() {
        User author = new User("alice", "alice@example.com", "password");
        Video video = new Video("Cats", "desc", "url", "thumb", 10.0, 100, 100, author);
        video.setId(42L);
        video.setLikeCount(5L);

        User liker = new User("bob", "bob@example.com", "password");
        liker.setId(2L);

        UserPrincipal principal = UserPrincipal.fromUser(liker);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        when(userRepository.findById(2L)).thenReturn(Optional.of(liker));
        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(videoLikeRepository.existsByVideoIdAndUserId(42L, 2L)).thenReturn(false);
        when(videoRepository.findLikeCountById(42L)).thenReturn(6L);

        VideoLikeDto result = videoService.likeVideo(42L);

        assertThat(result.videoId()).isEqualTo(42L);
        assertThat(result.likeCount()).isEqualTo(6L);
        assertThat(result.likedByMe()).isTrue();

        verify(videoLikeRepository).saveAndFlush(any(VideoLike.class));
        verify(videoRepository).incrementLikeCount(42L);
        verify(videoRepository, never()).save(any());
    }

    @Test
    void likeVideoIsIdempotentWhenAlreadyLiked() {
        User author = new User("alice", "alice@example.com", "password");
        Video video = new Video("Cats", "desc", "url", "thumb", 10.0, 100, 100, author);
        video.setId(42L);
        video.setLikeCount(5L);

        User liker = new User("bob", "bob@example.com", "password");
        liker.setId(2L);

        UserPrincipal principal = UserPrincipal.fromUser(liker);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        when(userRepository.findById(2L)).thenReturn(Optional.of(liker));
        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(videoLikeRepository.existsByVideoIdAndUserId(42L, 2L)).thenReturn(true);
        when(videoRepository.findLikeCountById(42L)).thenReturn(5L);

        VideoLikeDto result = videoService.likeVideo(42L);

        assertThat(result.videoId()).isEqualTo(42L);
        assertThat(result.likeCount()).isEqualTo(5L);
        assertThat(result.likedByMe()).isTrue();

        verify(videoLikeRepository, never()).saveAndFlush(any());
        verify(videoRepository, never()).incrementLikeCount(any());
    }

    @Test
    void unlikeVideoRejectsNullId() {
        assertThatThrownBy(() -> videoService.unlikeVideo(null))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    void unlikeVideoThrowsNotFoundWhenVideoDoesNotExist() {
        when(videoRepository.findById(999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> videoService.unlikeVideo(999L))
                .isInstanceOf(NotFoundException.class)
                .hasMessage("Video not found with id 999");
    }

    @Test
    void unlikeVideoThrowsBadCredentialsWhenAnonymous() {
        Video video = new Video();
        video.setId(42L);
        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));

        assertThatThrownBy(() -> videoService.unlikeVideo(42L))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Authentication required");
    }

    @Test
    void unlikeVideoDecrementsCountAndDeletesLike() {
        User author = new User("alice", "alice@example.com", "password");
        Video video = new Video("Cats", "desc", "url", "thumb", 10.0, 100, 100, author);
        video.setId(42L);
        video.setLikeCount(5L);

        User liker = new User("bob", "bob@example.com", "password");
        liker.setId(2L);

        UserPrincipal principal = UserPrincipal.fromUser(liker);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        when(userRepository.findById(2L)).thenReturn(Optional.of(liker));
        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(videoLikeRepository.deleteByVideoIdAndUserId(42L, 2L)).thenReturn(1);
        when(videoRepository.findLikeCountById(42L)).thenReturn(4L);

        VideoLikeDto result = videoService.unlikeVideo(42L);

        assertThat(result.videoId()).isEqualTo(42L);
        assertThat(result.likeCount()).isEqualTo(4L);
        assertThat(result.likedByMe()).isFalse();

        verify(videoRepository).decrementLikeCount(42L);
        verify(videoRepository, never()).save(any());
    }

    @Test
    void unlikeVideoIsIdempotentWhenNotLiked() {
        User author = new User("alice", "alice@example.com", "password");
        Video video = new Video("Cats", "desc", "url", "thumb", 10.0, 100, 100, author);
        video.setId(42L);
        video.setLikeCount(5L);

        User liker = new User("bob", "bob@example.com", "password");
        liker.setId(2L);

        UserPrincipal principal = UserPrincipal.fromUser(liker);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        when(userRepository.findById(2L)).thenReturn(Optional.of(liker));
        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(videoLikeRepository.deleteByVideoIdAndUserId(42L, 2L)).thenReturn(0);
        when(videoRepository.findLikeCountById(42L)).thenReturn(5L);

        VideoLikeDto result = videoService.unlikeVideo(42L);

        assertThat(result.videoId()).isEqualTo(42L);
        assertThat(result.likeCount()).isEqualTo(5L);
        assertThat(result.likedByMe()).isFalse();

        verify(videoRepository, never()).decrementLikeCount(any());
    }

    @Test
    void unlikeVideoNeverDecrementsBelowZero() {
        User author = new User("alice", "alice@example.com", "password");
        Video video = new Video("Cats", "desc", "url", "thumb", 10.0, 100, 100, author);
        video.setId(42L);
        video.setLikeCount(0L);

        User liker = new User("bob", "bob@example.com", "password");
        liker.setId(2L);

        UserPrincipal principal = UserPrincipal.fromUser(liker);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        when(userRepository.findById(2L)).thenReturn(Optional.of(liker));
        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(videoLikeRepository.deleteByVideoIdAndUserId(42L, 2L)).thenReturn(1);
        when(videoRepository.findLikeCountById(42L)).thenReturn(0L);

        VideoLikeDto result = videoService.unlikeVideo(42L);

        // The floor at zero is applied by VideoRepository.decrementLikeCount (see VideoRepositoryTest)
        assertThat(result.likeCount()).isEqualTo(0L);
        verify(videoRepository).decrementLikeCount(42L);
    }

    @Test
    void getLikeStatusReturnsCorrectState() {
        Video video = new Video();
        video.setId(42L);
        video.setLikeCount(15L);

        User liker = new User("bob", "bob@example.com", "password");
        liker.setId(2L);

        UserPrincipal principal = UserPrincipal.fromUser(liker);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));

        when(userRepository.findById(2L)).thenReturn(Optional.of(liker));
        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));
        when(videoLikeRepository.existsByVideoIdAndUserId(42L, 2L)).thenReturn(true);

        VideoLikeDto status = videoService.getLikeStatus(42L);

        assertThat(status.videoId()).isEqualTo(42L);
        assertThat(status.likeCount()).isEqualTo(15L);
        assertThat(status.likedByMe()).isTrue();
    }

    @Test
    void deleteVideo_owner_deletesVideoAndFiles(@TempDir Path tempDir) throws IOException {
        Path storePath = tempDir.resolve("store");
        Files.createDirectories(storePath);
        Path vidFile = storePath.resolve("vid42.mp4");
        Path thumbFile = storePath.resolve("vid42.webp");
        Files.writeString(vidFile, "video content");
        Files.writeString(thumbFile, "thumb content");

        VideoService service = new VideoService(
                videoRepository, commentRepository, videoViewRepository, videoLikeRepository, userRepository, null,
                storePath.toString()
        );

        User owner = new User("alice", "alice@example.com", "pass");
        Video video = new Video("Title", "vid42.mp4", owner);
        video.setId(42L);
        video.setThumbnailUrl("vid42.webp");

        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));

        service.deleteVideo(42L, "alice");

        verify(videoRepository).delete(video);
        assertThat(Files.exists(vidFile)).isFalse();
        assertThat(Files.exists(thumbFile)).isFalse();
    }

    @Test
    void deleteVideo_notOwner_throwsForbidden() {
        User owner = new User("alice", "alice@example.com", "pass");
        Video video = new Video("Title", "vid.mp4", owner);
        video.setId(42L);

        when(videoRepository.findById(42L)).thenReturn(Optional.of(video));

        assertThatThrownBy(() -> videoService.deleteVideo(42L, "mallory"))
                .isInstanceOf(ForbiddenException.class)
                .hasMessage("Only the owner can delete this video");

        verify(videoRepository, never()).delete(any());
    }

    @Test
    void deleteVideo_notFound_throwsNotFound() {
        when(videoRepository.findById(999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> videoService.deleteVideo(999L, "alice"))
                .isInstanceOf(NotFoundException.class)
                .hasMessage("Video not found with id 999");

        verify(videoRepository, never()).delete(any());
    }

    @Test
    void deleteVideo_anonymous_throwsBadCredentials() {
        assertThatThrownBy(() -> videoService.deleteVideo(42L, null))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Authentication required");

        assertThatThrownBy(() -> videoService.deleteVideo(42L, "   "))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Authentication required");

        verifyNoInteractions(videoRepository);
    }

    @Test
    void deleteVideo_nullId_throwsInvalidRequest() {
        assertThatThrownBy(() -> videoService.deleteVideo(null, "alice"))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("Video id must not be null");

        verifyNoInteractions(videoRepository);
    }

    @Test
    void deleteStoreFile_missingFile_doesNotThrow(@TempDir Path tempDir) {
        VideoService service = new VideoService(
                videoRepository, commentRepository, videoViewRepository, videoLikeRepository, userRepository, null,
                tempDir.toString()
        );

        service.deleteStoreFile("nonexistent.mp4");
        service.deleteStoreFile(null);
        service.deleteStoreFile("");
        service.deleteStoreFile("https://example.com/video.mp4");
    }

    @Test
    void deleteStoreFile_neverDeletesOutsideTheStore(@TempDir Path tempDir) throws IOException {
        Path store = Files.createDirectory(tempDir.resolve("store"));
        Path outside = Files.writeString(tempDir.resolve("outside.txt"), "keep me");
        Path inside = Files.writeString(store.resolve("inside.mp4"), "video");
        VideoService service = new VideoService(
                videoRepository, commentRepository, videoViewRepository, videoLikeRepository, userRepository, null,
                store.toString()
        );

        service.deleteStoreFile("../outside.txt");
        service.deleteStoreFile("/media/../outside.txt");
        service.deleteStoreFile(".");
        service.deleteStoreFile("/media/inside.mp4");

        assertThat(outside).exists();
        assertThat(store).exists();
        assertThat(inside).doesNotExist();
    }

    @Test
    void getRelatedVideos_returnsRepositoryResults() {
        List<VideoSummaryDto> expected = List.of(
                new VideoSummaryDto(2L, "Related 1", "bob", 40.0, 500L, "2.webp"),
                new VideoSummaryDto(3L, "Related 2", "carol", 25.0, 200L, "3.webp")
        );
        when(videoRepository.existsById(42L)).thenReturn(true);
        when(videoRepository.findRelatedVideos(42L, PageRequest.of(0, 8))).thenReturn(expected);

        List<VideoSummaryDto> actual = videoService.getRelatedVideos(42L, 8);

        assertThat(actual).isEqualTo(expected);
        verify(videoRepository).existsById(42L);
        verify(videoRepository).findRelatedVideos(42L, PageRequest.of(0, 8));
    }

    @Test
    void getRelatedVideos_unknownId_throwsNotFound() {
        when(videoRepository.existsById(999L)).thenReturn(false);

        assertThatThrownBy(() -> videoService.getRelatedVideos(999L, 8))
                .isInstanceOf(NotFoundException.class)
                .hasMessage("Video not found with id 999");

        verify(videoRepository, never()).findRelatedVideos(any(), any());
    }

    @Test
    void getRelatedVideos_invalidInput_throwsInvalidRequest() {
        assertThatThrownBy(() -> videoService.getRelatedVideos(null, 8))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("Video id must not be null");

        assertThatThrownBy(() -> videoService.getRelatedVideos(42L, 0))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("size must be between 1 and " + VideoService.MAX_PAGE_SIZE);

        assertThatThrownBy(() -> videoService.getRelatedVideos(42L, VideoService.MAX_PAGE_SIZE + 1))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessage("size must be between 1 and " + VideoService.MAX_PAGE_SIZE);

        verifyNoInteractions(videoRepository);
    }
}
