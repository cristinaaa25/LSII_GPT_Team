import React from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, Link } from 'react-router-dom';
import { usePublicProfile } from '../../hooks/usePublicProfile';
import VideoCard from '../../components/videos/VideoCard';
import NotFoundPage from '../NotFoundPage';
import SubscribeButton from '../../components/subscriptions/SubscribeButton';
import { formatSubscribers, resolveAvatarUrl } from '../../utils/format';
import Skeleton from '../../components/ui/Skeleton';
import Avatar from '../../components/ui/Avatar';
import EmptyState from '../../components/ui/EmptyState';

export const PublicProfilePage: React.FC = () => {
  const { t } = useTranslation();
  const { username } = useParams<{ username: string }>();
  const {
    profile,
    loading,
    error,
    notFound,
    videos,
    totalVideos,
    hasMore,
    loadingMore,
    loadMoreError,
    loadMore,
    applySubscription,
  } = usePublicProfile(username);

  if (loading) {
    return <Skeleton label={t('publicProfile.loading')} variant="cards" />;
  }

  if (error) {
    return (
      <div className="alert alert-danger my-4 text-center" role="alert">
        <h2 className="h4 alert-heading">{t('publicProfile.loadErrorTitle')}</h2>
        <p className="mb-3">{error}</p>
        <Link to="/" className="btn btn-primary">
          {t('publicProfile.backHome')}
        </Link>
      </div>
    );
  }

  if (notFound || !profile) {
    return (
      <NotFoundPage
        title={t('publicProfile.notFoundTitle')}
        message={t('publicProfile.notFoundMessage', { username })}
      />
    );
  }

  const avatar = resolveAvatarUrl(profile.avatarUrl);

  return (
    <div className="public-profile-page py-3">
      {/* Profile Header (Public view, strictly read-only) */}
      <header className="card shadow-sm mb-4" aria-label={t('publicProfile.header')}>
        <div className="card-body d-flex flex-column flex-sm-row align-items-center gap-4 p-4">
          <div>
            <Avatar src={avatar} name={profile.username} size={96} className="border fs-1" />
          </div>

          <div className="text-center text-sm-start flex-grow-1">
            <h1 className="h3 mb-1">{profile.displayName || profile.username}</h1>
            <div className="text-body-secondary mb-2">
              <span>@{profile.username}</span> · <span>{formatSubscribers(profile.subscriberCount)}</span>
            </div>
            {profile.description ? (
              <p className="mb-0 text-body" style={{ whiteSpace: 'pre-line' }}>
                {profile.description}
              </p>
            ) : (
              <p className="text-body-secondary small fst-italic mb-0">{t('publicProfile.noDescription')}</p>
            )}
          </div>

          <div className="text-center">
            <SubscribeButton
              channel={profile.username}
              subscribed={profile.subscribedByMe}
              onChange={applySubscription}
            />
          </div>
        </div>
      </header>

      {/* Videos Section */}
      <section aria-label={t('publicProfile.videos')}>
        <h2 className="h4 mb-3">
          {t('publicProfile.videosTitle')} <span className="text-body-secondary fs-6">({totalVideos})</span>
        </h2>

        {videos.length === 0 ? (
          <EmptyState message={t('publicProfile.noVideos')} illustration="videos" />
        ) : (
          <div className="row row-cols-1 row-cols-sm-2 row-cols-md-3 row-cols-lg-4 g-4">
            {videos.map((video) => (
              <div key={video.id} className="col">
                <VideoCard video={video} />
              </div>
            ))}
          </div>
        )}

        {loadMoreError && (
          <div className="alert alert-danger mt-3 text-center" role="alert">
            {loadMoreError}
          </div>
        )}

        {hasMore && (
          <div className="text-center mt-4">
            <button type="button" className="btn btn-soft" onClick={() => void loadMore()} disabled={loadingMore}>
              {loadingMore ? t('publicProfile.loadingMore') : t('publicProfile.loadMore')}
            </button>
          </div>
        )}
      </section>
    </div>
  );
};

export default PublicProfilePage;
