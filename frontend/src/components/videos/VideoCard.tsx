import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useHoverPreview } from '../../hooks/useHoverPreview';
import type { VideoSummary } from '../../types/video';
import { getEnv } from '../../utils/Env';
import { formatDuration, formatViews } from '../../utils/format';

/**
 * Interface representing the property definitions accepted by the VideoCard component.
 * This ensures strict type safety across the application when rendering video previews.
 */
interface VideoCardProps {
  /** The core summary data object containing video metadata, IDs, titles, and media URLs. */
  video: VideoSummary;
}

/**
 * VideoCard Component
 *
 * Renders an individual video item card including its thumbnail, preview video element,
 * author information, duration, views count, and associated navigation routes.
 * Handles mouse hover interactions to trigger delayed video previews with full coordinator management.
 */
const VideoCard: React.FC<VideoCardProps> = ({ video }) => {
  const { t } = useTranslation();
  /** Formatted duration string derived from raw video duration seconds. */
  const formattedDurationValue = formatDuration(video.duration);

  /** Computed media base URL for fetching static thumbnail assets. */
  const mediaBaseUrl = getEnv().MEDIA_BASE_URL;
  const computedThumbnailUrl = video.thumbnail ? `${mediaBaseUrl}/${video.thumbnail}` : null;
  const [failedThumbnailUrl, setFailedThumbnailUrl] = useState<string | null>(null);
  const showThumbnail = Boolean(computedThumbnailUrl && failedThumbnailUrl !== computedThumbnailUrl);

  /** Delayed, muted hover preview shared with the related-video cards. */
  const { previewSrc, videoRef, isPreviewVisible, onMouseEnter, onMouseLeave, onVideoError } = useHoverPreview(video);

  const videoElementClassNameString = `object-fit-cover w-100 h-100 position-absolute top-0 start-0 ${
    isPreviewVisible ? '' : 'd-none'
  }`;

  const detailRoutePathUrl = `/videos/${video.id}`;
  const authorRoutePathUrl = `/users/${encodeURIComponent(video.author)}`;

  return (
    <article
      className="card h-100 shadow-sm pt-card"
      aria-label={video.title}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {/* The thumbnail repeats the title link: hidden from screen readers and the tab order */}
      <Link
        to={detailRoutePathUrl}
        className="text-decoration-none text-reset d-block"
        tabIndex={-1}
        aria-hidden="true"
      >
        <div className="position-relative">
          <div className="ratio ratio-16x9 pt-thumb overflow-hidden">
            {showThumbnail && computedThumbnailUrl ? (
              <img
                src={computedThumbnailUrl}
                alt=""
                className="object-fit-cover"
                loading="lazy"
                onError={() => setFailedThumbnailUrl(computedThumbnailUrl)}
              />
            ) : (
              <div className="d-flex align-items-center justify-content-center pt-thumb-placeholder">
                <svg width="48" height="48" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path
                    fill="currentColor"
                    d="M8 5.5v13a1 1 0 0 0 1.53.85l10.2-6.5a1 1 0 0 0 0-1.7L9.53 4.65A1 1 0 0 0 8 5.5Z"
                  />
                </svg>
              </div>
            )}
            {previewSrc && (
              <video
                ref={videoRef}
                src={previewSrc}
                preload="none"
                muted
                playsInline
                tabIndex={-1}
                aria-hidden="true"
                className={videoElementClassNameString}
                onError={onVideoError}
              />
            )}
          </div>
          {formattedDurationValue && (
            <span
              className="badge text-bg-dark bg-opacity-75 position-absolute bottom-0 end-0 m-2"
              aria-label={t('videoCard.duration')}
            >
              {formattedDurationValue}
            </span>
          )}
        </div>
      </Link>
      <div className="card-body">
        <h2 className="card-title h6 text-truncate" title={video.title}>
          <Link to={detailRoutePathUrl} className="text-decoration-none text-reset">
            {video.title}
          </Link>
        </h2>
        <p className="card-text text-body-secondary small mb-0">
          <Link
            to={authorRoutePathUrl}
            className="text-decoration-none text-body-secondary"
            aria-label={t('videoCard.author', { author: video.author })}
          >
            {video.author}
          </Link>
        </p>
        <p className="card-text text-body-secondary small">{formatViews(video.views)}</p>
      </div>
    </article>
  );
};

export default VideoCard;
