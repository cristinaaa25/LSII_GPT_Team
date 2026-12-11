import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useHoverPreview } from '../../hooks/useHoverPreview';
import { useRelatedVideos } from '../../hooks/useRelatedVideos';
import type { VideoSummary } from '../../types/video';
import { getEnv } from '../../utils/Env';
import { formatDuration, formatViews } from '../../utils/format';
import EmptyState from '../ui/EmptyState';
import Skeleton from '../ui/Skeleton';

interface Props {
  videoId: number;
  size?: number;
}

const resolveThumbnailUrl = (thumbnail: string | null): string | null => {
  if (!thumbnail) return null;
  const trimmed = thumbnail.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${getEnv().MEDIA_BASE_URL}/${trimmed.replace(/^\//, '')}`;
};

interface RelatedVideoCardProps {
  video: VideoSummary;
}

/** Compact horizontal card: edge-to-edge thumbnail on the left (with hover preview), text on the right. */
const RelatedVideoCard: React.FC<RelatedVideoCardProps> = ({ video }) => {
  const { t } = useTranslation();
  const detailRoute = `/videos/${video.id}`;
  const authorRoute = `/users/${encodeURIComponent(video.author)}`;
  const thumbnailUrl = resolveThumbnailUrl(video.thumbnail);
  const [failedThumbnailUrl, setFailedThumbnailUrl] = useState<string | null>(null);
  const showThumbnail = Boolean(thumbnailUrl && failedThumbnailUrl !== thumbnailUrl);
  const duration = formatDuration(video.duration);
  const { previewSrc, videoRef, isPreviewVisible, onMouseEnter, onMouseLeave, onVideoError } = useHoverPreview(video);

  return (
    <article
      className="card shadow-sm pt-card pt-related-card flex-row"
      aria-label={video.title}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {/* The thumbnail repeats the title link: hidden from screen readers and the tab order */}
      <Link
        to={detailRoute}
        className="text-decoration-none text-reset flex-shrink-0 position-relative overflow-hidden pt-thumb pt-related-thumb"
        tabIndex={-1}
        aria-hidden="true"
      >
        {showThumbnail && thumbnailUrl ? (
          <img
            src={thumbnailUrl}
            alt=""
            className="pt-related-thumb-media"
            loading="lazy"
            onError={() => setFailedThumbnailUrl(thumbnailUrl)}
          />
        ) : (
          <div className="d-flex align-items-center justify-content-center pt-related-thumb-media pt-thumb-placeholder">
            <svg width="32" height="32" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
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
            className={`pt-related-thumb-media ${isPreviewVisible ? '' : 'd-none'}`}
            onError={onVideoError}
          />
        )}
        {duration && (
          <span
            className="badge text-bg-dark bg-opacity-75 position-absolute bottom-0 end-0 m-1"
            aria-label={t('videoCard.duration')}
          >
            {duration}
          </span>
        )}
      </Link>
      <div className="card-body py-2 px-3 min-w-0 d-flex flex-column justify-content-center">
        <h3 className="h6 card-title mb-1 pt-related-title" title={video.title}>
          <Link to={detailRoute} className="text-decoration-none text-reset">
            {video.title}
          </Link>
        </h3>
        <p className="card-text text-body-secondary small mb-0 text-truncate">
          <Link
            to={authorRoute}
            className="text-decoration-none text-body-secondary"
            aria-label={t('videoCard.author', { author: video.author })}
          >
            {video.author}
          </Link>
        </p>
        <p className="card-text text-body-secondary small mb-0">{formatViews(video.views)}</p>
      </div>
    </article>
  );
};

const RelatedVideos: React.FC<Props> = ({ videoId, size = 8 }) => {
  const { t } = useTranslation();
  const { videos, loading, error } = useRelatedVideos(videoId, size);

  return (
    <section aria-label={t('related.list')}>
      <h2 className="h5 mb-3">{t('related.title')}</h2>

      {loading && <Skeleton label={t('related.loading')} variant="list" count={4} />}

      {!loading && error && (
        <div className="alert alert-danger mb-0" role="alert">
          {t('related.loadError')}
        </div>
      )}

      {!loading && !error && videos.length === 0 && <EmptyState message={t('related.empty')} illustration="videos" />}

      {!loading && !error && videos.length > 0 && (
        <div className="d-flex flex-column gap-3">
          {videos.map((video) => (
            <RelatedVideoCard key={video.id} video={video} />
          ))}
        </div>
      )}
    </section>
  );
};

export default RelatedVideos;
