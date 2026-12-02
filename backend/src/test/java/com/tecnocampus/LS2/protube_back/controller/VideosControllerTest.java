package com.tecnocampus.LS2.protube_back.controller;

import com.tecnocampus.LS2.protube_back.configuration.SecurityConfig;
import com.tecnocampus.LS2.protube_back.dto.CategoryCountDto;
import com.tecnocampus.LS2.protube_back.dto.PageDto;
import com.tecnocampus.LS2.protube_back.dto.VideoDetailDto;
import com.tecnocampus.LS2.protube_back.dto.VideoLikeDto;
import com.tecnocampus.LS2.protube_back.dto.VideoSummaryDto;
import com.tecnocampus.LS2.protube_back.dto.VideoUpdateRequestDto;
import com.tecnocampus.LS2.protube_back.exception.ForbiddenException;
import com.tecnocampus.LS2.protube_back.exception.InvalidRequestException;
import com.tecnocampus.LS2.protube_back.exception.NotFoundException;
import com.tecnocampus.LS2.protube_back.services.VideoService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.Collections;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(VideosController.class)
@Import(SecurityConfig.class)
@ActiveProfiles("test")
class VideosControllerTest {

    @Autowired
    MockMvc mockMvc;

    @MockBean
    VideoService videoService;

    @Test
    void getVideosReturnsRequestedPage() throws Exception {
        var video = new VideoSummaryDto(7L, "Cats", "channel", 30.5, 1200L, "42.webp");
        when(videoService.getVideos(1, 5, null, "newest")).thenReturn(new PageDto<>(List.of(video), 1, 5, 6, 2, true));

        mockMvc.perform(get("/api/videos").param("page", "1").param("size", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(7))
                .andExpect(jsonPath("$.content[0].title").value("Cats"))
                .andExpect(jsonPath("$.content[0].author").value("channel"))
                .andExpect(jsonPath("$.content[0].duration").value(30.5))
                .andExpect(jsonPath("$.content[0].views").value(1200))
                .andExpect(jsonPath("$.content[0].thumbnail").value("42.webp"))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.size").value(5))
                .andExpect(jsonPath("$.totalElements").value(6))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.last").value(true));
    }

    @Test
    void getVideosUsesDefaultPagination() throws Exception {
        when(videoService.getVideos(0, 12, null, "newest")).thenReturn(new PageDto<>(List.of(), 0, 12, 0, 0, true));

        mockMvc.perform(get("/api/videos"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isEmpty());

        verify(videoService).getVideos(0, 12, null, "newest");
    }

    @Test
    void getVideosReturnsBadRequestForInvalidPagination() throws Exception {
        when(videoService.getVideos(-1, 12, null, "newest")).thenThrow(new InvalidRequestException("page must be >= 0"));

        mockMvc.perform(get("/api/videos").param("page", "-1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("page must be >= 0"));
    }

    @Test
    void getVideosForwardsCategoryAndSort() throws Exception {
        var video = new VideoSummaryDto(10L, "Gameplay", "gamer", 120.0, 5000L, "thumb.webp");
        when(videoService.getVideos(0, 12, "Gaming", "views"))
                .thenReturn(new PageDto<>(List.of(video), 0, 12, 1, 1, true));

        mockMvc.perform(get("/api/videos")
                        .param("category", "Gaming")
                        .param("sort", "views"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value(10))
                .andExpect(jsonPath("$.content[0].title").value("Gameplay"));

        verify(videoService).getVideos(0, 12, "Gaming", "views");
    }

    @Test
    void getVideosReturnsBadRequestForUnknownSort() throws Exception {
        when(videoService.getVideos(0, 12, null, "invalid"))
                .thenThrow(new InvalidRequestException("Unknown sort: invalid"));

        mockMvc.perform(get("/api/videos").param("sort", "invalid"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Unknown sort: invalid"));
    }

    @Test
    void getCategoriesReturnsListOfCategoryCounts() throws Exception {
        when(videoService.getCategories()).thenReturn(List.of(
                new CategoryCountDto("Gaming", 10),
                new CategoryCountDto("Music", 5)
        ));

        mockMvc.perform(get("/api/videos/categories"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].name").value("Gaming"))
                .andExpect(jsonPath("$[0].count").value(10))
                .andExpect(jsonPath("$[0].category").value("Gaming"))
                .andExpect(jsonPath("$[1].name").value("Music"))
                .andExpect(jsonPath("$[1].count").value(5))
                .andExpect(jsonPath("$[1].category").value("Music"));

        verify(videoService).getCategories();
    }

    @Test
    void searchVideosIsPublicAndForwardsQueryAndPagination() throws Exception {
        var video = new VideoSummaryDto(7L, "Cats", "channel", 30.5, 1200L, "42.webp");
        when(videoService.searchVideos("cat", 1, 5)).thenReturn(new PageDto<>(List.of(video), 1, 5, 6, 2, true));

        mockMvc.perform(get("/api/videos/search").param("q", "cat").param("page", "1").param("size", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].title").value("Cats"))
                .andExpect(jsonPath("$.totalElements").value(6));
    }

    @Test
    void searchVideosDefaultsToEmptyQueryAndFirstPage() throws Exception {
        when(videoService.searchVideos("", 0, 12)).thenReturn(new PageDto<>(List.of(), 0, 12, 0, 0, true));

        mockMvc.perform(get("/api/videos/search"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content").isEmpty());

        verify(videoService).searchVideos("", 0, 12);
    }

    @Test
    void getVideosReturnsBadRequestForNonNumericPage() throws Exception {
        mockMvc.perform(get("/api/videos").param("page", "abc"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void getVideoReturnsVideoDetailDto() throws Exception {
        Instant now = Instant.parse("2026-10-25T10:00:00Z");
        VideoDetailDto detail = new VideoDetailDto(
                42L,
                "Funny cats",
                "Cats playing with yarn",
                List.of("cats", "funny"),
                List.of("Animals"),
                "alice",
                now,
                150L,
                25L,
                3L,
                "42.mp4",
                "42.webp",
                false,
                0L,
                false);

        when(videoService.getVideo(42L)).thenReturn(detail);

        mockMvc.perform(get("/api/videos/42"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(42))
                .andExpect(jsonPath("$.title").value("Funny cats"))
                .andExpect(jsonPath("$.description").value("Cats playing with yarn"))
                .andExpect(jsonPath("$.tags[0]").value("cats"))
                .andExpect(jsonPath("$.tags[1]").value("funny"))
                .andExpect(jsonPath("$.categories[0]").value("Animals"))
                .andExpect(jsonPath("$.author").value("alice"))
                .andExpect(jsonPath("$.uploadDate").value("2026-10-25T10:00:00Z"))
                .andExpect(jsonPath("$.views").value(150))
                .andExpect(jsonPath("$.likes").value(25))
                .andExpect(jsonPath("$.commentCount").value(3))
                .andExpect(jsonPath("$.videoUrl").value("42.mp4"))
                .andExpect(jsonPath("$.thumbnailUrl").value("42.webp"));
    }

    @Test
    void getVideoReturns404WhenNotFound() throws Exception {
        when(videoService.getVideo(999L)).thenThrow(new NotFoundException("Video not found with id 999"));

        mockMvc.perform(get("/api/videos/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Video not found with id 999"));
    }

    @Test
    void getRelatedVideosUsesDefaultSizeAndReturnsSummaries() throws Exception {
        var related = List.of(
                new VideoSummaryDto(10L, "Related A", "alice", 45.0, 800L, "10.webp"),
                new VideoSummaryDto(11L, "Related B", "bob", 20.0, 300L, "11.webp")
        );
        when(videoService.getRelatedVideos(42L, 8)).thenReturn(related);

        mockMvc.perform(get("/api/videos/42/related"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].id").value(10))
                .andExpect(jsonPath("$[0].title").value("Related A"))
                .andExpect(jsonPath("$[0].author").value("alice"))
                .andExpect(jsonPath("$[0].duration").value(45.0))
                .andExpect(jsonPath("$[0].views").value(800))
                .andExpect(jsonPath("$[0].thumbnail").value("10.webp"));

        verify(videoService).getRelatedVideos(42L, 8);
    }

    @Test
    void getRelatedVideosForwardsCustomSize() throws Exception {
        when(videoService.getRelatedVideos(42L, 4)).thenReturn(List.of());

        mockMvc.perform(get("/api/videos/42/related").param("size", "4"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isEmpty());

        verify(videoService).getRelatedVideos(42L, 4);
    }

    @Test
    void getRelatedVideosReturns404ForUnknownVideo() throws Exception {
        when(videoService.getRelatedVideos(999L, 8)).thenThrow(new NotFoundException("Video not found with id 999"));

        mockMvc.perform(get("/api/videos/999/related"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Video not found with id 999"));
    }

    @Test
    void getRelatedVideosReturns400ForInvalidSize() throws Exception {
        when(videoService.getRelatedVideos(42L, 0))
                .thenThrow(new InvalidRequestException("size must be between 1 and 100"));

        mockMvc.perform(get("/api/videos/42/related").param("size", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("size must be between 1 and 100"));
    }

    @Test
    void registerViewReturnsOk() throws Exception {
        doNothing().when(videoService).registerView(42L);

        mockMvc.perform(post("/api/videos/42/views"))
                .andExpect(status().isOk());

        verify(videoService).registerView(42L);
    }

    @Test
    void registerViewReturns404WhenNotFound() throws Exception {
        doThrow(new NotFoundException("Video not found with id 999")).when(videoService).registerView(999L);

        mockMvc.perform(post("/api/videos/999/views"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Video not found with id 999"));
    }

    @Test
    @WithMockUser(username = "alice")
    void uploadVideoReturnsCreatedWhenAuthenticated() throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "sample content".getBytes());
        Instant now = Instant.parse("2026-10-25T10:00:00Z");
        VideoDetailDto created = new VideoDetailDto(
                99L,
                "Uploaded Video",
                "Description of uploaded",
                List.of("tag1"),
                List.of("Gaming"),
                "alice",
                now,
                0L,
                0L,
                0L,
                "uuid.mp4",
                "uuid.webp",
                false,
                0L,
                false
        );

        when(videoService.uploadVideo(any(), eq("Uploaded Video"), eq("Description of uploaded"), any(), any(), any(), eq("alice")))
                .thenReturn(created);

        mockMvc.perform(multipart("/api/videos")
                        .file(file)
                        .param("title", "Uploaded Video")
                        .param("description", "Description of uploaded")
                        .param("tags", "tag1")
                        .param("category", "Gaming"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(99))
                .andExpect(jsonPath("$.title").value("Uploaded Video"))
                .andExpect(jsonPath("$.author").value("alice"))
                .andExpect(jsonPath("$.videoUrl").value("uuid.mp4"))
                .andExpect(jsonPath("$.thumbnailUrl").value("uuid.webp"));
    }

    @Test
    void uploadVideoReturnsUnauthorizedWhenUnauthenticated() throws Exception {
        MockMultipartFile file = new MockMultipartFile("file", "clip.mp4", "video/mp4", "sample content".getBytes());

        mockMvc.perform(multipart("/api/videos")
                        .file(file)
                        .param("title", "Uploaded Video")
                        .param("description", "Description of uploaded"))
                .andExpect(status().isUnauthorized());
    }

    private static final String VALID_UPDATE = """
            {"title": "New title", "description": "New description",
             "tags": ["cats", "funny"], "categories": ["Pets"]}
            """;

    private static VideoDetailDto updatedVideo() {
        return new VideoDetailDto(42L, "New title", "New description", List.of("cats", "funny"), List.of("Pets"),
                "alice", Instant.parse("2026-10-25T10:00:00Z"), 5L, 1L, 2L, "42.mp4", "42.webp", false, 0L, false);
    }

    @Test
    @WithMockUser(username = "alice")
    void updateVideoReturnsUpdatedVideoForOwner() throws Exception {
        var expectedRequest = new VideoUpdateRequestDto(
                "New title", "New description", List.of("cats", "funny"), List.of("Pets"));
        when(videoService.updateVideo(42L, expectedRequest, "alice")).thenReturn(updatedVideo());

        mockMvc.perform(put("/api/videos/42").contentType(MediaType.APPLICATION_JSON).content(VALID_UPDATE))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(42))
                .andExpect(jsonPath("$.title").value("New title"))
                .andExpect(jsonPath("$.description").value("New description"))
                .andExpect(jsonPath("$.tags[1]").value("funny"))
                .andExpect(jsonPath("$.categories[0]").value("Pets"))
                .andExpect(jsonPath("$.commentCount").value(2));
    }

    @Test
    @WithMockUser(username = "mallory")
    void updateVideoReturnsForbiddenForAnotherUser() throws Exception {
        when(videoService.updateVideo(eq(42L), any(), eq("mallory")))
                .thenThrow(new ForbiddenException("Only the owner can edit this video"));

        mockMvc.perform(put("/api/videos/42").contentType(MediaType.APPLICATION_JSON).content(VALID_UPDATE))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.detail").value("Only the owner can edit this video"));
    }

    @Test
    void updateVideoReturnsUnauthorizedWhenAnonymous() throws Exception {
        mockMvc.perform(put("/api/videos/42").contentType(MediaType.APPLICATION_JSON).content(VALID_UPDATE))
                .andExpect(status().isUnauthorized());

        verify(videoService, never()).updateVideo(any(), any(), any());
    }

    @Test
    @WithMockUser(username = "alice")
    void updateVideoReturnsNotFoundForUnknownVideo() throws Exception {
        when(videoService.updateVideo(eq(999L), any(), eq("alice")))
                .thenThrow(new NotFoundException("Video not found with id 999"));

        mockMvc.perform(put("/api/videos/999").contentType(MediaType.APPLICATION_JSON).content(VALID_UPDATE))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Video not found with id 999"));
    }

    @Test
    @WithMockUser(username = "alice")
    void updateVideoRejectsBlankTitle() throws Exception {
        String body = """
                {"title": "  ", "description": "d", "tags": [], "categories": []}
                """;

        mockMvc.perform(put("/api/videos/42").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Title is required"));

        verify(videoService, never()).updateVideo(any(), any(), any());
    }

    @Test
    @WithMockUser(username = "alice")
    void updateVideoRejectsTooLongTitle() throws Exception {
        String body = """
                {"title": "%s", "description": "d", "tags": [], "categories": []}
                """.formatted("x".repeat(256));

        mockMvc.perform(put("/api/videos/42").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Title must not exceed 255 characters"));
    }

    @Test
    @WithMockUser(username = "alice")
    void updateVideoRejectsMissingDescription() throws Exception {
        String body = """
                {"title": "t", "tags": [], "categories": []}
                """;

        mockMvc.perform(put("/api/videos/42").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Description is required"));
    }

    @Test
    @WithMockUser(username = "alice")
    void updateVideoRejectsBlankTag() throws Exception {
        String body = """
                {"title": "t", "description": "d", "tags": ["ok", " "], "categories": []}
                """;

        mockMvc.perform(put("/api/videos/42").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Tags must not be blank"));
    }

    @Test
    @WithMockUser(username = "alice")
    void updateVideoRejectsTooManyTags() throws Exception {
        String tags = String.join(",", Collections.nCopies(21, "\"t\""));
        String body = """
                {"title": "t", "description": "d", "tags": [%s], "categories": []}
                """.formatted(tags);

        mockMvc.perform(put("/api/videos/42").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("A video can have at most 20 tags"));
    }

    @Test
    @WithMockUser(username = "alice")
    void updateVideoRejectsMissingCategories() throws Exception {
        String body = """
                {"title": "t", "description": "d", "tags": []}
                """;

        mockMvc.perform(put("/api/videos/42").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Categories are required (use an empty list for none)"));
    }

    @Test
    @WithMockUser(username = "alice")
    void updateVideoRejectsMalformedJson() throws Exception {
        mockMvc.perform(put("/api/videos/42").contentType(MediaType.APPLICATION_JSON).content("{not json"))
                .andExpect(status().isBadRequest());

        verify(videoService, never()).updateVideo(any(), any(), any());
    }

    @Test
    void directControllerCallsThrowBadCredentialsWhenPrincipalNull() {
        VideosController controller = new VideosController(videoService);
        MockMultipartFile file = new MockMultipartFile("file", "vid.mp4", "video/mp4", new byte[]{1});

        assertThatThrownBy(() -> controller.uploadVideo(file, "title", "desc", List.of(), List.of(), null, null))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Authentication required");

        assertThatThrownBy(() -> controller.updateVideo(1L, new VideoUpdateRequestDto("t", "d", List.of(), List.of()), null))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Authentication required");

        assertThatThrownBy(() -> controller.deleteVideo(1L, null))
                .isInstanceOf(BadCredentialsException.class)
                .hasMessage("Authentication required");
    }

    @Test
    @WithMockUser(username = "alice")
    void deleteVideo_owner_returns204() throws Exception {
        doNothing().when(videoService).deleteVideo(42L, "alice");

        mockMvc.perform(delete("/api/videos/42"))
                .andExpect(status().isNoContent());

        verify(videoService).deleteVideo(42L, "alice");
    }

    @Test
    @WithMockUser(username = "mallory")
    void deleteVideo_anotherUser_returns403() throws Exception {
        doThrow(new ForbiddenException("Only the owner can delete this video"))
                .when(videoService).deleteVideo(42L, "mallory");

        mockMvc.perform(delete("/api/videos/42"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.detail").value("Only the owner can delete this video"));
    }

    @Test
    void deleteVideo_anonymous_returns401() throws Exception {
        mockMvc.perform(delete("/api/videos/42"))
                .andExpect(status().isUnauthorized());

        verify(videoService, never()).deleteVideo(any(), any());
    }

    @Test
    @WithMockUser(username = "alice")
    void deleteVideo_notFound_returns404() throws Exception {
        doThrow(new NotFoundException("Video not found with id 999"))
                .when(videoService).deleteVideo(999L, "alice");

        mockMvc.perform(delete("/api/videos/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Video not found with id 999"));
    }

    @Test
    void likeVideo_unauthenticated_returns401() throws Exception {
        mockMvc.perform(put("/api/videos/42/like"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "bob")
    void likeVideo_authenticated_returns200() throws Exception {
        when(videoService.likeVideo(42L)).thenReturn(new VideoLikeDto(42L, 10L, true));

        mockMvc.perform(put("/api/videos/42/like"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoId").value(42))
                .andExpect(jsonPath("$.likeCount").value(10))
                .andExpect(jsonPath("$.likedByMe").value(true));
    }

    @Test
    @WithMockUser(username = "bob")
    void likeVideo_notFound_returns404() throws Exception {
        when(videoService.likeVideo(999L)).thenThrow(new NotFoundException("Video not found with id 999"));

        mockMvc.perform(put("/api/videos/999/like"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Video not found with id 999"));
    }

    @Test
    @WithMockUser(username = "bob")
    void likeVideo_concurrentDuplicate_returns200WithLikeStatus() throws Exception {
        when(videoService.likeVideo(42L)).thenThrow(new DataIntegrityViolationException("duplicate key"));
        when(videoService.getLikeStatus(42L)).thenReturn(new VideoLikeDto(42L, 10L, true));

        mockMvc.perform(put("/api/videos/42/like"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoId").value(42))
                .andExpect(jsonPath("$.likeCount").value(10))
                .andExpect(jsonPath("$.likedByMe").value(true));
    }

    @Test
    void unlikeVideo_unauthenticated_returns401() throws Exception {
        mockMvc.perform(delete("/api/videos/42/like"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "bob")
    void unlikeVideo_authenticated_returns200() throws Exception {
        when(videoService.unlikeVideo(42L)).thenReturn(new VideoLikeDto(42L, 9L, false));

        mockMvc.perform(delete("/api/videos/42/like"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.videoId").value(42))
                .andExpect(jsonPath("$.likeCount").value(9))
                .andExpect(jsonPath("$.likedByMe").value(false));
    }

    @Test
    @WithMockUser(username = "bob")
    void unlikeVideo_notFound_returns404() throws Exception {
        when(videoService.unlikeVideo(999L)).thenThrow(new NotFoundException("Video not found with id 999"));

        mockMvc.perform(delete("/api/videos/999/like"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.detail").value("Video not found with id 999"));
    }
}
