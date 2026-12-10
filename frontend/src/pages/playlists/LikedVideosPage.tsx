import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useLikedVideos } from '../../hooks/useLikedVideos';
import { useToast } from '../../hooks/useToast';
import { translateError } from '../../i18n/errors';
import PlaylistVideoGrid from '../../components/playlists/PlaylistVideoGrid';
import Skeleton from '../../components/ui/Skeleton';
import EmptyState from '../../components/ui/EmptyState';
import Icon from '../../components/ui/Icon';

/** Protected page displaying the user's derived "Liked videos" system playlist (newest liked first). */
export const LikedVideosPage: React.FC = () => {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { videos, totalVideos, loading, error, hasMore, loadingMore, loadMoreError, loadMore, removeVideo, refresh } =
    useLikedVideos();

  const handleRemoveVideo = async (videoId: number) => {
    try {
      await removeVideo(videoId);
    } catch (err) {
      showToast(translateError(err, 'errors.load.unlikeVideo'), 'error');
    }
  };

  if (loading) {
    return <Skeleton label={t('likedVideos.loading')} variant="cards" />;
  }

  if (error) {
    return (
      <div className="alert alert-danger my-4 text-center" role="alert">
        <h2 className="h4 alert-heading">{t('likedVideos.loadErrorTitle')}</h2>
        <p className="mb-3">{error}</p>
        <button type="button" className="btn btn-primary" onClick={() => void refresh()}>
          <Icon name="refresh" />
          {t('common.tryAgain')}
        </button>
      </div>
    );
  }

  return (
    <div className="liked-videos-page py-3">
      <div className="mb-3">
        <Link to="/playlists" className="btn btn-ghost btn-sm">
          <Icon name="arrow-left" />
          {t('playlistDetail.backToPlaylists')}
        </Link>
      </div>

      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <div className="d-flex align-items-center gap-2">
          <Icon name="thumbs-up" size={24} />
          <h1 className="h3 mb-0">{t('likedVideos.title')}</h1>
          <span className="text-body-secondary fs-5">({totalVideos})</span>
          <span className="badge bg-secondary-subtle text-secondary-emphasis d-inline-flex align-items-center gap-1">
            <Icon name="lock" size={12} />
            {t('playlists.system')}
          </span>
        </div>

        {videos.length > 0 && (
          <Link to={`/videos/${videos[0].id}`} className="btn btn-primary">
            <Icon name="play" />
            {t('likedVideos.playAll')}
          </Link>
        )}
      </div>

      {videos.length === 0 ? (
        <EmptyState
          message={t('likedVideos.empty')}
          illustration="playlist"
          action={
            <Link to="/" className="btn btn-primary">
              {t('playlistDetail.browse')}
            </Link>
          }
        />
      ) : (
        <PlaylistVideoGrid
          sectionLabel={t('likedVideos.videos')}
          videos={videos}
          addedLabel={(ago) => t('likedVideos.liked', { ago })}
          removeText={t('likedVideos.remove')}
          removingText={t('likedVideos.removing')}
          removeAriaLabel={(title) => t('likedVideos.removeLabel', { title })}
          onRemove={(videoId) => void handleRemoveVideo(videoId)}
          hasMore={hasMore}
          loadingMore={loadingMore}
          loadMoreError={loadMoreError}
          onLoadMore={() => void loadMore()}
        />
      )}
    </div>
  );
};

export default LikedVideosPage;
