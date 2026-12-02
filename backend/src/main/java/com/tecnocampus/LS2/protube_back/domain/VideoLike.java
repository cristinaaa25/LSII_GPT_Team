package com.tecnocampus.LS2.protube_back.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PostLoad;
import jakarta.persistence.PostPersist;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;
import jakarta.persistence.UniqueConstraint;
import org.springframework.data.domain.Persistable;
import java.time.Instant;
import java.util.Objects;

@Entity
@Table(name = "video_likes", uniqueConstraints = {
        @UniqueConstraint(name = "uq_video_likes_user_video", columnNames = {"user_id", "video_id"})
})
@IdClass(VideoLikeId.class)
public class VideoLike implements Persistable<VideoLikeId> {

    @Id
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Id
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "video_id", nullable = false)
    private Video video;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    /**
     * The id is assigned (user + video), so without this Spring Data's save() would call merge(): merge SELECTs the
     * row first and, if a concurrent request has just committed the same like, silently "updates" it instead of
     * failing on the primary key, letting likeVideo increment the counter twice. A new VideoLike is always
     * persisted (INSERT), so a concurrent duplicate fails with DataIntegrityViolationException as intended.
     */
    @Transient
    private boolean isNew = true;

    public VideoLike() {
    }

    public VideoLike(Video video, User user) {
        this.video = video;
        this.user = user;
        this.createdAt = Instant.now();
    }

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
    }

    public Video getVideo() {
        return video;
    }

    public void setVideo(Video video) {
        this.video = video;
    }

    @Override
    public VideoLikeId getId() {
        return new VideoLikeId(user != null ? user.getId() : null, video != null ? video.getId() : null);
    }

    @Override
    public boolean isNew() {
        return isNew;
    }

    @PostLoad
    @PostPersist
    void markNotNew() {
        this.isNew = false;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        VideoLike videoLike = (VideoLike) o;
        return Objects.equals(user, videoLike.user) && Objects.equals(video, videoLike.video);
    }

    @Override
    public int hashCode() {
        return Objects.hash(user, video);
    }
}
