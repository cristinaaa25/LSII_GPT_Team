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
import com.tecnocampus.LS2.protube_back.repository.SubscriptionRepository;
import com.tecnocampus.LS2.protube_back.repository.UserRepository;
import com.tecnocampus.LS2.protube_back.repository.VideoLikeRepository;
import com.tecnocampus.LS2.protube_back.repository.VideoRepository;
import com.tecnocampus.LS2.protube_back.repository.VideoViewRepository;
import com.tecnocampus.LS2.protube_back.security.UserPrincipal;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartFile;


import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@Service
public class VideoService {

    private static final Logger LOG = LoggerFactory.getLogger(VideoService.class);

    public static final int MAX_PAGE_SIZE = 100;
    public static final long MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB
    // Same limits as VideoUpdateRequestDto, so an uploaded video can always be saved again from the editor
    public static final int MAX_DESCRIPTION_LENGTH = 5000;
    public static final int MAX_TAGS = 20;
    public static final int MAX_TAG_LENGTH = 50;
    public static final int MAX_CATEGORIES = 5;
    public static final int MAX_CATEGORY_LENGTH = 100;
    private static final long FFMPEG_TIMEOUT_SECONDS = 10;

    // Raster formats only: an SVG served from /media could run scripts on our origin
    private static final Map<String, String> THUMBNAIL_EXTENSIONS = Map.of(
            "image/png", ".png",
            "image/jpeg", ".jpg",
            "image/webp", ".webp");

    static final Sort NEWEST_FIRST = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));
    static final Sort OLDEST_FIRST = Sort.by(Sort.Order.asc("createdAt"), Sort.Order.asc("id"));
    static final Sort VIEWS_FIRST = Sort.by(Sort.Order.desc("viewCount"), Sort.Order.desc("id"));
    static final Sort LIKES_FIRST = Sort.by(Sort.Order.desc("likeCount"), Sort.Order.desc("id"));

    private final VideoRepository videoRepository;
    private final CommentRepository commentRepository;
    private final VideoViewRepository videoViewRepository;
    private final VideoLikeRepository videoLikeRepository;
    private final UserRepository userRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final String storeDir;
    private final long dedupMinutes;
    private final Clock clock;

    @Autowired
    public VideoService(
            VideoRepository videoRepository,
            CommentRepository commentRepository,
            VideoViewRepository videoViewRepository,
            VideoLikeRepository videoLikeRepository,
            UserRepository userRepository,
            SubscriptionRepository subscriptionRepository,
            @Value("${pro_tube.store.dir:target/test-store/}") String storeDir,
            @Value("${pro_tube.views.dedup-minutes:30}") long dedupMinutes,
            @Autowired(required = false) Clock clock) {
        this.videoRepository = videoRepository;
        this.commentRepository = commentRepository;
        this.videoViewRepository = videoViewRepository;
        this.videoLikeRepository = videoLikeRepository;
        this.userRepository = userRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.storeDir = storeDir != null ? storeDir : "target/test-store/";
        this.dedupMinutes = dedupMinutes;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public VideoService(
            VideoRepository videoRepository,
            CommentRepository commentRepository,
            VideoViewRepository videoViewRepository,
            VideoLikeRepository videoLikeRepository,
            UserRepository userRepository,
            SubscriptionRepository subscriptionRepository,
            String storeDir) {
        this(videoRepository, commentRepository, videoViewRepository, videoLikeRepository, userRepository,
                subscriptionRepository, storeDir, 30L, Clock.systemUTC());
    }

    public VideoService(
            VideoRepository videoRepository,
            CommentRepository commentRepository,
            VideoViewRepository videoViewRepository,
            VideoLikeRepository videoLikeRepository,
            UserRepository userRepository,
            String storeDir) {
        this(videoRepository, commentRepository, videoViewRepository, videoLikeRepository, userRepository, null,
                storeDir, 30L, Clock.systemUTC());
    }

    public VideoService(
            VideoRepository videoRepository,
            CommentRepository commentRepository,
            VideoViewRepository videoViewRepository,
            VideoLikeRepository videoLikeRepository,
            UserRepository userRepository,
            String storeDir,
            long dedupMinutes,
            Clock clock) {
        this(videoRepository, commentRepository, videoViewRepository, videoLikeRepository, userRepository, null,
                storeDir, dedupMinutes, clock);
    }

    public VideoService(
            VideoRepository videoRepository,
            CommentRepository commentRepository,
            VideoViewRepository videoViewRepository,
            UserRepository userRepository,
            String storeDir) {
        this(videoRepository, commentRepository, videoViewRepository, null, userRepository, storeDir);
    }

    static Sort resolveSort(String sort) {
        if (sort == null || sort.isBlank() || sort.equalsIgnoreCase("newest")) {
            return NEWEST_FIRST;
        }
        String normalized = sort.trim().toLowerCase(Locale.ROOT);
        return switch (normalized) {
            case "oldest" -> OLDEST_FIRST;
            case "views" -> VIEWS_FIRST;
            case "likes" -> LIKES_FIRST;
            default -> throw new InvalidRequestException("Unknown sort: " + sort);
        };
    }

    @Transactional(readOnly = true)
    public PageDto<VideoSummaryDto> getVideos(int page, int size) {
        return getVideos(page, size, null, "newest");
    }

    @Transactional(readOnly = true)
    public PageDto<VideoSummaryDto> getVideos(int page, int size, String category, String sort) {
        validatePage(page, size);
        Sort sortOrder = resolveSort(sort);
        PageRequest pageRequest = PageRequest.of(page, size, sortOrder);
        Page<Video> videoPage;
        if (category == null || category.isBlank()) {
            videoPage = videoRepository.findAllBy(pageRequest);
        } else {
            videoPage = videoRepository.findByCategoryIgnoreCase(category.trim(), pageRequest);
        }
        return PageDto.from(videoPage.map(VideoService::toSummary));
    }

    @Transactional(readOnly = true)
    public List<CategoryCountDto> getCategories() {
        return videoRepository.findCategoryCounts().stream()
                .map(row -> new CategoryCountDto((String) row[0], ((Number) row[1]).longValue()))
                .toList();
    }

    /** Ranked search over title, tags and description; a blank query returns the whole catalog. */
    @Transactional(readOnly = true)
    public PageDto<VideoSummaryDto> searchVideos(String query, int page, int size) {
        validatePage(page, size);
        if (query == null || query.isBlank()) {
            return getVideos(page, size);
        }
        // The query already orders by relevance, so the page request must stay unsorted
        String escaped = escapeLike(query);
        return PageDto.from(videoRepository.search(toLikePattern(query), escaped + "%", "% " + escaped + "%",
                        PageRequest.of(page, size))
                .map(VideoService::toSummary));
    }

    /** Lower-cases the query, escapes LIKE wildcards so they match literally and wraps it in {@code %}. */
    static String toLikePattern(String query) {
        return "%" + escapeLike(query) + "%";
    }

    /** Trims and lower-cases the query and escapes {@code \}, {@code %} and {@code _} with a backslash. */
    static String escapeLike(String query) {
        return query.trim().toLowerCase(Locale.ROOT)
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    static void validatePage(int page, int size) {
        if (page < 0) {
            throw new InvalidRequestException("page must be greater than or equal to 0");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new InvalidRequestException("size must be between 1 and " + MAX_PAGE_SIZE);
        }
    }

    @Transactional(readOnly = true)
    public VideoDetailDto getVideo(Long id) {
        if (id == null) {
            throw new InvalidRequestException("Video id must not be null");
        }
        Video video = videoRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Video not found with id " + id));
        long commentCount = commentRepository.countByVideoId(id);
        User currentUser = findCurrentAuthenticatedUser();
        boolean likedByMe = currentUser != null
                && videoLikeRepository != null
                && videoLikeRepository.existsByVideoIdAndUserId(id, currentUser.getId());
        return toDetailFor(video, commentCount, likedByMe, currentUser);
    }

    /**
     * Returns up to {@code size} videos related to {@code id}, ranked by shared tags (x2) and categories (x1),
     * then views, excluding the video itself and filling any remaining slots with the most viewed videos.
     */
    @Transactional(readOnly = true)
    public List<VideoSummaryDto> getRelatedVideos(Long id, int size) {
        if (id == null) {
            throw new InvalidRequestException("Video id must not be null");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new InvalidRequestException("size must be between 1 and " + MAX_PAGE_SIZE);
        }
        if (!videoRepository.existsById(id)) {
            throw new NotFoundException("Video not found with id " + id);
        }
        return videoRepository.findRelatedVideos(id, PageRequest.of(0, size));
    }

    @Transactional
    public VideoDetailDto uploadVideo(
            MultipartFile file,
            String title,
            String description,
            List<String> tags,
            List<String> categories,
            MultipartFile thumbnail,
            String username) {
        if (username == null || username.isBlank()) {
            throw new BadCredentialsException("Authentication required");
        }
        User uploader = userRepository.findByUsername(username)
                .orElseThrow(() -> new BadCredentialsException("User not found: " + username));

        if (file == null || file.isEmpty()) {
            throw new InvalidRequestException("Video file is required");
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new MaxUploadSizeExceededException(MAX_FILE_SIZE);
        }

        String contentType = file.getContentType();
        String filename = file.getOriginalFilename();
        boolean isMp4ContentType = "video/mp4".equalsIgnoreCase(contentType);
        boolean isMp4Extension = filename != null && filename.toLowerCase(Locale.ROOT).endsWith(".mp4");
        if (!isMp4ContentType || !isMp4Extension) {
            throw new InvalidRequestException("Only video/mp4 files are supported");
        }

        if (title == null || title.isBlank()) {
            throw new InvalidRequestException("Title is required");
        }
        if (title.trim().length() > 255) {
            throw new InvalidRequestException("Title must not exceed 255 characters");
        }
        if (description == null || description.isBlank()) {
            throw new InvalidRequestException("Description is required");
        }
        if (description.trim().length() > MAX_DESCRIPTION_LENGTH) {
            throw new InvalidRequestException("Description must not exceed " + MAX_DESCRIPTION_LENGTH + " characters");
        }

        String thumbExt = ".webp";
        if (thumbnail != null && !thumbnail.isEmpty()) {
            String thumbContentType = thumbnail.getContentType();
            String allowedExt = thumbContentType == null
                    ? null
                    : THUMBNAIL_EXTENSIONS.get(thumbContentType.toLowerCase(Locale.ROOT));
            if (allowedExt == null) {
                throw new InvalidRequestException("Thumbnail must be a PNG, JPG or WEBP image");
            }
            ImageSignature.requireMatches(thumbnail, thumbContentType);
            // Taken from the validated type, never from the user's file name
            thumbExt = allowedExt;
        }

        List<String> cleanTags = normalizeLabels(splitCommaSeparated(tags));
        List<String> cleanCategories = normalizeLabels(splitCommaSeparated(categories));
        validateLabels(cleanTags, MAX_TAGS, MAX_TAG_LENGTH, "tags");
        validateLabels(cleanCategories, MAX_CATEGORIES, MAX_CATEGORY_LENGTH, "categories");

        Path tempVideo = null;
        Path tempThumb = null;
        Path targetVideo = null;
        Path targetThumb = null;

        try {
            tempVideo = Files.createTempFile("protube-upload-", ".mp4");
            file.transferTo(tempVideo);

            if (thumbnail != null && !thumbnail.isEmpty()) {
                tempThumb = Files.createTempFile("protube-thumb-", thumbExt);
                thumbnail.transferTo(tempThumb);
            } else {
                tempThumb = generateThumbnailWithFfmpeg(tempVideo);
            }

            VideoProbe probe = probeVideo(tempVideo);

            Path storeDirPath = Path.of(storeDir);
            Files.createDirectories(storeDirPath);

            String newId = UUID.randomUUID().toString();
            String videoFileName = newId + ".mp4";
            targetVideo = storeDirPath.resolve(videoFileName);

            String thumbFileName = null;
            if (tempThumb != null && Files.exists(tempThumb)) {
                thumbFileName = newId + thumbExt;
                targetThumb = storeDirPath.resolve(thumbFileName);
            }

            Files.move(tempVideo, targetVideo, StandardCopyOption.REPLACE_EXISTING);
            tempVideo = null;

            if (tempThumb != null && targetThumb != null) {
                Files.move(tempThumb, targetThumb, StandardCopyOption.REPLACE_EXISTING);
                tempThumb = null;
            }

            Video video = new Video(
                    title.trim(),
                    description.trim(),
                    videoFileName,
                    thumbFileName,
                    probe.duration(),
                    probe.width(),
                    probe.height(),
                    uploader
            );
            video.setTags(cleanTags);
            video.setCategories(cleanCategories);

            Video saved = videoRepository.save(video);
            return toDetailFor(saved, 0L, false, uploader);

        } catch (Exception e) {
            if (targetVideo != null) {
                try {
                    Files.deleteIfExists(targetVideo);
                } catch (IOException ignored) {}
            }
            if (targetThumb != null) {
                try {
                    Files.deleteIfExists(targetThumb);
                } catch (IOException ignored) {}
            }
            if (e instanceof InvalidRequestException ire) {
                throw ire;
            }
            if (e instanceof BadCredentialsException bce) {
                throw bce;
            }
            if (e instanceof MaxUploadSizeExceededException musee) {
                throw musee;
            }
            throw new RuntimeException("Failed to upload video: " + e.getMessage(), e);
        } finally {
            if (tempVideo != null) {
                try {
                    Files.deleteIfExists(tempVideo);
                } catch (IOException ignored) {}
            }
            if (tempThumb != null) {
                try {
                    Files.deleteIfExists(tempThumb);
                } catch (IOException ignored) {}
            }
        }
    }

    Path generateThumbnailWithFfmpeg(Path videoPath) {
        Path tempThumb = null;
        try {
            tempThumb = Files.createTempFile("protube-thumb-", ".webp");
            boolean success = runFfmpegFrameExtract(videoPath, tempThumb, "00:00:01");
            if (!success) {
                success = runFfmpegFrameExtract(videoPath, tempThumb, "00:00:00");
            }
            if (success && Files.exists(tempThumb) && Files.size(tempThumb) > 0) {
                return tempThumb;
            }
            Files.deleteIfExists(tempThumb);
        } catch (Exception e) {
            LOG.warn("Thumbnail generation with ffmpeg skipped or failed: {}", e.getMessage());
            if (tempThumb != null) {
                try {
                    Files.deleteIfExists(tempThumb);
                } catch (IOException ignored) {}
            }
        }
        return null;
    }

    private boolean runFfmpegFrameExtract(Path videoPath, Path outputPath, String timestamp) {
        List<String> command = List.of(
                "ffmpeg", "-y", "-ss", timestamp,
                "-i", videoPath.toAbsolutePath().toString(),
                "-vframes", "1",
                outputPath.toAbsolutePath().toString());
        return runTool(command, null);
    }

    VideoProbe probeVideo(Path videoPath) {
        Path output = null;
        try {
            output = Files.createTempFile("protube-probe-", ".txt");
            List<String> command = List.of(
                    "ffprobe", "-v", "error",
                    "-select_streams", "v:0",
                    "-show_entries", "stream=width,height:format=duration",
                    "-of", "default=noprint_wrappers=1:nokey=1",
                    videoPath.toAbsolutePath().toString());
            if (runTool(command, output)) {
                List<String> lines = Files.readAllLines(output).stream().filter(s -> !s.isBlank()).toList();
                return new VideoProbe(
                        lines.size() > 2 ? parseDouble(lines.get(2)) : null,
                        !lines.isEmpty() ? parseInteger(lines.get(0)) : null,
                        lines.size() > 1 ? parseInteger(lines.get(1)) : null);
            }
        } catch (IOException e) {
            LOG.warn("Could not read ffprobe output: {}", e.getMessage());
        } finally {
            deleteQuietly(output);
        }
        return new VideoProbe(null, null, null);
    }

    /**
     * Runs ffmpeg/ffprobe with a timeout. Output goes to a file (or is discarded) so a full pipe can never block
     * the process, and a process that does not finish in time is killed.
     */
    private boolean runTool(List<String> command, Path stdout) {
        Process process = null;
        try {
            ProcessBuilder pb = new ProcessBuilder(command)
                    .redirectError(ProcessBuilder.Redirect.DISCARD)
                    .redirectOutput(stdout != null
                            ? ProcessBuilder.Redirect.to(stdout.toFile())
                            : ProcessBuilder.Redirect.DISCARD);
            process = pb.start();
            if (!process.waitFor(FFMPEG_TIMEOUT_SECONDS, TimeUnit.SECONDS)) {
                LOG.warn("{} did not finish in {} s and was killed", command.get(0), FFMPEG_TIMEOUT_SECONDS);
                return false;
            }
            return process.exitValue() == 0;
        } catch (IOException e) {
            // Typically "Cannot run program": without ffmpeg uploads have no thumbnail, duration or resolution
            LOG.warn("{} is not available, skipping: {}", command.get(0), e.getMessage());
            return false;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        } finally {
            if (process != null && process.isAlive()) {
                process.destroyForcibly();
            }
        }
    }

    private static Integer parseInteger(String value) {
        try {
            return Integer.parseInt(value.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static Double parseDouble(String value) {
        try {
            return Double.parseDouble(value.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static void deleteQuietly(Path path) {
        if (path == null) {
            return;
        }
        try {
            Files.deleteIfExists(path);
        } catch (IOException ignored) {
            // Best effort: it is only a temporary file
        }
    }

    record VideoProbe(Double duration, Integer width, Integer height) {}

    /** Splits form values like {@code "a, b"} into separate entries; blanks are dropped. */
    private static List<String> splitCommaSeparated(List<String> values) {
        List<String> result = new ArrayList<>();
        if (values == null) {
            return result;
        }
        for (String value : values) {
            if (value == null) {
                continue;
            }
            for (String part : value.split(",")) {
                if (!part.isBlank()) {
                    result.add(part);
                }
            }
        }
        return result;
    }

    private static void validateLabels(List<String> labels, int maxCount, int maxLength, String name) {
        if (labels.size() > maxCount) {
            throw new InvalidRequestException("A video can have at most " + maxCount + " " + name);
        }
        for (String label : labels) {
            if (label.length() > maxLength) {
                throw new InvalidRequestException(
                        "Each of the " + name + " must not exceed " + maxLength + " characters");
            }
        }
    }

    /** Replaces title, description, tags and categories. Only the uploader may edit (404 before 403). */
    @Transactional
    public VideoDetailDto updateVideo(Long id, VideoUpdateRequestDto request, String username) {
        if (id == null) {
            throw new InvalidRequestException("Video id must not be null");
        }
        if (username == null || username.isBlank()) {
            throw new BadCredentialsException("Authentication required");
        }
        Video video = videoRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Video not found with id " + id));
        if (video.getUploader() == null || !username.equals(video.getUploader().getUsername())) {
            throw new ForbiddenException("Only the owner can edit this video");
        }

        video.setTitle(request.title().trim());
        video.setDescription(request.description().trim());
        // Mutate the managed collections so Hibernate rewrites the rows instead of replacing the proxies
        video.getTags().clear();
        video.getTags().addAll(normalizeLabels(request.tags()));
        video.getCategories().clear();
        video.getCategories().addAll(normalizeLabels(request.categories()));

        Video saved = videoRepository.save(video);
        User currentUser = findCurrentAuthenticatedUser();
        boolean likedByMe = currentUser != null
                && videoLikeRepository != null
                && videoLikeRepository.existsByVideoIdAndUserId(id, currentUser.getId());
        return toDetailFor(saved, commentRepository.countByVideoId(id), likedByMe, currentUser);
    }

    /**
     * Detail plus the author's channel data: subscriber count and whether {@code viewer} follows the author.
     * Two queries at most (count, exists); never subscribed on your own video, and false when there is no viewer.
     */
    private VideoDetailDto toDetailFor(Video video, long commentCount, boolean likedByMe, User viewer) {
        User author = video.getUploader();
        long subscriberCount = 0L;
        boolean subscribedByMe = false;
        if (subscriptionRepository != null && author != null && author.getId() != null) {
            subscriberCount = subscriptionRepository.countByChannelId(author.getId());
            subscribedByMe = viewer != null
                    && viewer.getId() != null
                    && !viewer.getId().equals(author.getId())
                    && subscriptionRepository.existsBySubscriberIdAndChannelId(viewer.getId(), author.getId());
        }
        return toDetail(video, commentCount, likedByMe, subscriberCount, subscribedByMe);
    }

    /** Deletes the video and dependent rows. Files are deleted after transaction commit. Only the uploader may delete (404 before 403). */
    @Transactional
    public void deleteVideo(Long id, String username) {
        if (id == null) {
            throw new InvalidRequestException("Video id must not be null");
        }
        if (username == null || username.isBlank()) {
            throw new BadCredentialsException("Authentication required");
        }
        Video video = videoRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Video not found with id " + id));
        if (video.getUploader() == null || !username.equals(video.getUploader().getUsername())) {
            throw new ForbiddenException("Only the owner can delete this video");
        }

        String videoUrl = video.getVideoUrl();
        String thumbnailUrl = video.getThumbnailUrl();

        videoRepository.delete(video);

        scheduleFileDeletion(videoUrl, thumbnailUrl);
    }

    private void scheduleFileDeletion(String videoUrl, String thumbnailUrl) {
        Runnable deleteAction = () -> {
            deleteStoreFile(videoUrl);
            deleteStoreFile(thumbnailUrl);
        };

        if (TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    deleteAction.run();
                }
            });
        } else {
            deleteAction.run();
        }
    }

    void deleteStoreFile(String fileName) {
        if (fileName == null || fileName.isBlank() || fileName.startsWith("http://") || fileName.startsWith("https://")) {
            return;
        }
        String cleanName = fileName.startsWith("/media/") ? fileName.substring("/media/".length()) : fileName;
        try {
            Path storeRoot = Path.of(storeDir).toAbsolutePath().normalize();
            Path filePath = storeRoot.resolve(cleanName).normalize();
            if (!filePath.startsWith(storeRoot) || filePath.equals(storeRoot)) {
                LOG.warn("Refusing to delete a path outside the video store: {}", fileName);
                return;
            }
            if (Files.exists(filePath)) {
                Files.delete(filePath);
                LOG.info("Deleted video store file: {}", filePath);
            } else {
                LOG.warn("Video store file to delete not found: {}", filePath);
            }
        } catch (IOException e) {
            LOG.warn("Failed to delete video store file: {} - {}", fileName, e.getMessage());
        }
    }

    /** Trims each label and drops case-insensitive duplicates, keeping the first spelling and the order. */
    static List<String> normalizeLabels(List<String> labels) {
        Map<String, String> unique = new LinkedHashMap<>();
        for (String label : labels) {
            String trimmed = label.trim();
            unique.putIfAbsent(trimmed.toLowerCase(Locale.ROOT), trimmed);
        }
        return new ArrayList<>(unique.values());
    }

    @Transactional
    public VideoLikeDto likeVideo(Long videoId) {
        if (videoId == null) {
            throw new InvalidRequestException("Video id must not be null");
        }
        Video video = videoRepository.findById(videoId)
                .orElseThrow(() -> new NotFoundException("Video not found with id " + videoId));

        User currentUser = requireCurrentAuthenticatedUser();
        if (!videoLikeRepository.existsByVideoIdAndUserId(video.getId(), currentUser.getId())) {
            // A concurrent duplicate fails here on the primary key; the controller answers with the current state
            videoLikeRepository.saveAndFlush(new VideoLike(video, currentUser));
            videoRepository.incrementLikeCount(video.getId());
        }

        return new VideoLikeDto(video.getId(), videoRepository.findLikeCountById(video.getId()), true);
    }

    @Transactional
    public VideoLikeDto unlikeVideo(Long videoId) {
        if (videoId == null) {
            throw new InvalidRequestException("Video id must not be null");
        }
        Video video = videoRepository.findById(videoId)
                .orElseThrow(() -> new NotFoundException("Video not found with id " + videoId));

        User currentUser = requireCurrentAuthenticatedUser();
        // Only the request that actually removed the row decrements, so concurrent unlikes count once
        if (videoLikeRepository.deleteByVideoIdAndUserId(video.getId(), currentUser.getId()) > 0) {
            videoRepository.decrementLikeCount(video.getId());
        }

        return new VideoLikeDto(video.getId(), videoRepository.findLikeCountById(video.getId()), false);
    }

    @Transactional(readOnly = true)
    public VideoLikeDto getLikeStatus(Long videoId) {
        if (videoId == null) {
            throw new InvalidRequestException("Video id must not be null");
        }
        Video video = videoRepository.findById(videoId)
                .orElseThrow(() -> new NotFoundException("Video not found with id " + videoId));

        User currentUser = findCurrentAuthenticatedUser();
        boolean liked = currentUser != null
                && videoLikeRepository != null
                && videoLikeRepository.existsByVideoIdAndUserId(videoId, currentUser.getId());
        long likeCount = video.getLikeCount() != null ? Math.max(0L, video.getLikeCount()) : 0L;
        return new VideoLikeDto(video.getId(), likeCount, liked);
    }

    User requireCurrentAuthenticatedUser() {
        User user = findCurrentAuthenticatedUser();
        if (user == null) {
            throw new BadCredentialsException("Authentication required");
        }
        return user;
    }

    @Transactional
    public void registerView(Long id) {
        if (id == null) {
            throw new InvalidRequestException("Video id must not be null");
        }
        Video video = videoRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Video not found with id " + id));

        User viewer = findCurrentAuthenticatedUser();
        Instant now = clock.instant();

        if (viewer != null && dedupMinutes > 0) {
            Instant cutoff = now.minus(Duration.ofMinutes(dedupMinutes));
            if (videoViewRepository.existsByVideoIdAndViewerIdAndViewedAtGreaterThanEqual(id, viewer.getId(), cutoff)) {
                return;
            }
        }

        VideoView view = new VideoView(video, viewer, now);
        videoViewRepository.save(view);
        long currentCount = video.getViewCount() != null ? video.getViewCount() : 0L;
        video.setViewCount(currentCount + 1);
        videoRepository.save(video);
    }

    private User findCurrentAuthenticatedUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return null;
        }
        if (auth.getPrincipal() instanceof UserPrincipal principal) {
            return userRepository.findById(principal.getId()).orElse(null);
        }
        return userRepository.findByUsername(auth.getName()).orElse(null);
    }

    public static VideoSummaryDto toSummary(Video video) {
        return new VideoSummaryDto(
                video.getId(),
                video.getTitle(),
                video.getUploader().getUsername(),
                video.getDuration(),
                video.getViewCount(),
                video.getThumbnailUrl());
    }

    static VideoDetailDto toDetail(Video video, long commentCount) {
        return toDetail(video, commentCount, false);
    }

    static VideoDetailDto toDetail(Video video, long commentCount, boolean likedByMe) {
        return toDetail(video, commentCount, likedByMe, 0L, false);
    }

    static VideoDetailDto toDetail(Video video, long commentCount, boolean likedByMe, long authorSubscriberCount,
                                   boolean subscribedByMe) {
        return new VideoDetailDto(
                video.getId(),
                video.getTitle(),
                video.getDescription(),
                video.getTags() != null ? new ArrayList<>(video.getTags()) : List.of(),
                video.getCategories() != null ? new ArrayList<>(video.getCategories()) : List.of(),
                video.getUploader() != null ? video.getUploader().getUsername() : null,
                video.getCreatedAt(),
                video.getViewCount(),
                video.getLikeCount(),
                commentCount,
                video.getVideoUrl(),
                video.getThumbnailUrl(),
                likedByMe,
                authorSubscriberCount,
                subscribedByMe);
    }
}

