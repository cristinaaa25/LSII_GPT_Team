import React from 'react';
import { useTranslation } from 'react-i18next';
import type { PlaylistVideo } from '../../types/playlist';
import { formatTimeAgo } from '../../utils/format';
import VideoCard from '../videos/VideoCard';
import Icon from '../ui/Icon';

interface Props {
  sectionLabel: string;
  videos: PlaylistVideo[];
  addedLabel: (ago: string) => string;
  removeText: string;
  removingText: string;
  removeAriaLabel: (title: string) => string;
  removingIds?: Set<number>;
  onRemove: (videoId: number) => void;
  hasMore?: boolean;
  loadingMore?: boolean;
  loadMoreError?: string | null;
  onLoadMore?: () => void;
}

/** Shared responsive 4-column grid of playlist video cards with timestamps, remove actions, and optional "Load more". */
export const PlaylistVideoGrid: React.FC<Props> = ({
  sectionLabel,
  videos,
  addedLabel,
  removeText,
  removingText,
  removeAriaLabel,
  removingIds,
  onRemove,
  hasMore = false,
  loadingMore = false,
  loadMoreError = null,
  onLoadMore,
}) => {
  const { t } = useTranslation();

  return (
    <section aria-label={sectionLabel}>
      <div className="row row-cols-1 row-cols-sm-2 row-cols-md-3 row-cols-lg-4 g-4">
        {videos.map((video) => {
          const addedAgo = formatTimeAgo(video.addedAt);
          const removing = removingIds?.has(video.id) ?? false;
          return (
            <div key={video.id} className="col d-flex flex-column">
              <VideoCard video={video} />
              <div className="d-flex flex-wrap justify-content-between align-items-center mt-1 gap-1">
                <span className="text-body-secondary small">{addedAgo ? addedLabel(addedAgo) : ''}</span>
                <button
                  type="button"
                  className="btn btn-ghost-danger btn-sm"
                  aria-label={removeAriaLabel(video.title)}
                  disabled={removing}
                  onClick={() => onRemove(video.id)}
                >
                  <Icon name="trash" />
                  {removing ? removingText : removeText}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {loadMoreError && (
        <div className="alert alert-danger mt-3 text-center" role="alert">
          {loadMoreError}
        </div>
      )}

      {hasMore && onLoadMore && (
        <div className="text-center mt-4">
          <button type="button" className="btn btn-soft" onClick={onLoadMore} disabled={loadingMore}>
            {loadingMore ? t('common.loading') : t('common.loadMore')}
          </button>
        </div>
      )}
    </section>
  );
};

export default PlaylistVideoGrid;
