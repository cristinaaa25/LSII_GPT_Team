import React, { useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import CommentSection from '../../components/videos/CommentSection';
import VideoEditForm from '../../components/videos/VideoEditForm';
import NotFoundPage from '../NotFoundPage';
import SubscribeButton from '../../components/subscriptions/SubscribeButton';
import SaveToPlaylistDropdown from '../../components/playlists/SaveToPlaylistDropdown';
import Skeleton from '../../components/ui/Skeleton';
import { AuthContext } from '../../context/AuthContext';
import { useVideoDetail } from '../../hooks/useVideoDetail';
import { useToast } from '../../hooks/useToast';
import { invalidateLikedVideos } from '../../services/playlistService';
import { videoService } from '../../services/videoService';
import { getEnv } from '../../utils/Env';
import { formatDate, formatNumber, formatSubscribers, formatViews } from '../../utils/format';
import { SubscriptionStatus } from '../../types/user';
import Icon from '../../components/ui/Icon';
import Avatar from '../../components/ui/Avatar';
import VideoPlayer from '../../components/videos/VideoPlayer';
import RelatedVideos from '../../components/videos/RelatedVideos';
import { errorMsg, renderMessage, type Message } from '../../i18n/messages';
import { translateCategory } from '../../i18n/labels';

const resolveMediaUrl = (value: string | undefined, fallback: string): string => {
  if (!value) return `${getEnv().MEDIA_BASE_URL}/${fallback}`;

  const normalized = value.trim();
  if (/^https?:\/\//i.test(normalized)) return normalized;

  return `${getEnv().MEDIA_BASE_URL}/${normalized.replace(/^\//, '')}`;
};

const VideoDetailPage: React.FC = () => {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { video, loading, error, notFound, registerView, replaceVideo } = useVideoDetail(id);
  const currentUser = useContext(AuthContext)?.user ?? null;
  const [editing, setEditing] = useState(false);
  const { showToast } = useToast();
  const [userLiked, setUserLiked] = useState<boolean | null>(null);
  const [likeOffset, setLikeOffset] = useState<number>(0);
  const [likeErrorMessage, setLikeError] = useState<Message | null>(null);
  const likeError = renderMessage(likeErrorMessage);
  const [likePending, setLikePending] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteErrorMessage, setDeleteError] = useState<Message | null>(null);
  const deleteError = renderMessage(deleteErrorMessage);

  useEffect(() => {
    setUserLiked(null);
    setLikeOffset(0);
    setLikeError(null);
    setShowDeleteModal(false);
    setDeleteError(null);
  }, [id]);

  const liked = userLiked !== null ? userLiked : Boolean(video?.likedByMe);

  const handleSubscriptionChange = (status: SubscriptionStatus) => {
    // Ignore a late answer for another author (the user moved to another video meanwhile)
    if (video && status.username === video.author) {
      replaceVideo({
        ...video,
        authorSubscriberCount: status.subscriberCount,
        subscribedByMe: status.subscribedByMe,
      });
    }
  };
  const likeCount = Math.max(0, (video?.likes ?? 0) + likeOffset);

  const handleDeleteVideo = async () => {
    if (!video || video.id === undefined) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await videoService.deleteVideo(video.id);
      setShowDeleteModal(false);
      navigate(`/users/${encodeURIComponent(video.author)}`);
    } catch (err: unknown) {
      setDeleteError(errorMsg(err, 'video.errors.delete', { byStatus: { 403: 'video.errors.forbidden' } }));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleToggleLike = async () => {
    // One request at a time: fast clicks could otherwise reach the server out of order
    if (!video || video.id === undefined || likePending) return;
    const prevLiked = liked;
    const prevOffset = likeOffset;

    const newLiked = !prevLiked;
    const newOffset = newLiked ? prevOffset + 1 : prevOffset - 1;

    setUserLiked(newLiked);
    setLikeOffset(newOffset);
    setLikeError(null);
    setLikePending(true);

    try {
      if (newLiked) {
        await videoService.likeVideo(video.id);
      } else {
        await videoService.unlikeVideo(video.id);
      }
      invalidateLikedVideos();
    } catch (err: unknown) {
      setUserLiked(prevLiked);
      setLikeOffset(prevOffset);
      setLikeError(errorMsg(err, 'video.errors.like'));
    } finally {
      setLikePending(false);
    }
  };
  const videoSrc = resolveMediaUrl(video?.videoUrl, `${id}.mp4`);
  // Uploads without ffmpeg have no thumbnail: no poster rather than guessing a file that does not exist
  const posterSrc = video?.thumbnailUrl ? resolveMediaUrl(video.thumbnailUrl, '') : undefined;

  if (loading) {
    return <Skeleton label={t('video.loading')} variant="detail" />;
  }

  if (error) {
    return (
      <div className="alert alert-danger my-4 text-center" role="alert">
        <h2 className="h4 alert-heading">{t('video.loadErrorTitle')}</h2>
        <p className="mb-3">{t('video.loadErrorMessage')}</p>
        <Link to="/" className="btn btn-primary">
          {t('video.backToCatalog')}
        </Link>
      </div>
    );
  }

  if (notFound || !video) {
    return <NotFoundPage title={t('video.notFoundTitle')} message={t('video.notFoundMessage')} />;
  }

  const isOwner = currentUser !== null && currentUser.username === video.author;

  return (
    <article className="video-detail-page">
      <div className="pt-watch-layout">
        <div className="pt-watch-main">
          <VideoPlayer src={videoSrc} poster={posterSrc} title={video.title} onPlay={registerView} autoPlay />

          <header className="mb-3">
            <h1 className="h3 mb-3">{video.title}</h1>
            <div className="pt-video-actions">
              {/* Channel: avatar + name + Subscribe, on one centre line */}
              <div className="pt-action-row">
                <div className="d-flex align-items-center gap-2">
                  {/* Same destination as the name link: hidden from assistive tech and the tab order */}
                  <Link to={`/users/${encodeURIComponent(video.author)}`} tabIndex={-1} aria-hidden="true">
                    <Avatar name={video.author} size={40} alt="" />
                  </Link>
                  <span className="d-flex flex-column lh-sm">
                    <Link
                      to={`/users/${encodeURIComponent(video.author)}`}
                      className="fw-semibold text-body text-decoration-none"
                    >
                      {video.author}
                    </Link>
                    <span className="small text-body-secondary">
                      {formatSubscribers(video.authorSubscriberCount ?? 0)}
                    </span>
                  </span>
                </div>
                <SubscribeButton
                  channel={video.author}
                  subscribed={Boolean(video.subscribedByMe)}
                  onChange={handleSubscriptionChange}
                />
              </div>

              {/* Actions: Like, Save and (owner) Edit / Delete, all 40px pills */}
              <div className="pt-action-row">
                {currentUser ? (
                  <button
                    type="button"
                    className={`btn ${liked ? 'btn-tint' : 'btn-soft'}`}
                    aria-pressed={liked}
                    onClick={handleToggleLike}
                    disabled={likePending}
                    aria-label={liked ? t('video.unlike') : t('video.like')}
                  >
                    <Icon name="thumbs-up" filled={liked} />
                    <span>{t('video.likes', { count: likeCount, value: formatNumber(likeCount) })}</span>
                  </button>
                ) : (
                  <Link to="/login" className="btn btn-soft" aria-label={t('video.loginToLike')}>
                    <Icon name="thumbs-up" />
                    <span>{t('video.likes', { count: likeCount, value: formatNumber(likeCount) })}</span>
                  </Link>
                )}
                {video.id !== undefined && <SaveToPlaylistDropdown videoId={video.id} />}
                {isOwner && !editing && video.id !== undefined && (
                  <>
                    <button type="button" className="btn btn-soft" onClick={() => setEditing(true)}>
                      <Icon name="pencil" />
                      {t('video.edit')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-soft-danger"
                      onClick={() => {
                        setDeleteError(null);
                        setShowDeleteModal(true);
                      }}
                    >
                      <Icon name="trash" />
                      {t('video.delete')}
                    </button>
                  </>
                )}
              </div>
            </div>
            {likeError && (
              <div className="alert alert-danger py-1 px-2 small mt-2 mb-0" role="alert">
                {likeError}
              </div>
            )}
          </header>

          {editing && video.id !== undefined && (
            <VideoEditForm
              video={{ ...video, id: video.id }}
              onSaved={(updated) => {
                replaceVideo(updated);
                setEditing(false);
                showToast(t('video.saved'));
              }}
              onCancel={() => setEditing(false)}
            />
          )}

          {video.categories && video.categories.length > 0 && (
            <div className="mb-2">
              <span className="text-body-secondary small me-2">{t('video.categories')}</span>
              {video.categories.map((cat) => (
                <span key={cat} className="badge bg-primary-subtle text-primary-emphasis me-1">
                  {translateCategory(cat)}
                </span>
              ))}
            </div>
          )}

          {video.tags && video.tags.length > 0 && (
            <div className="mb-3">
              <span className="text-body-secondary small me-2">{t('video.tags')}</span>
              {video.tags.map((tag) => (
                <span key={tag} className="badge bg-secondary-subtle text-secondary-emphasis me-1">
                  #{tag}
                </span>
              ))}
            </div>
          )}

          <section className="card bg-body-tertiary border-0 p-3 mb-0" aria-label={t('video.description')}>
            <p className="fw-semibold small mb-1">
              <span>{formatViews(video.views)}</span>
              {video.uploadDate && (
                <span className="ms-2">{t('video.uploadedOn', { date: formatDate(video.uploadDate) })}</span>
              )}
            </p>
            {video.description && (
              <p className="card-text mb-0" style={{ whiteSpace: 'pre-line' }}>
                {video.description}
              </p>
            )}
          </section>
        </div>

        <aside className="pt-watch-related" aria-label={t('video.related')}>
          {video.id !== undefined && <RelatedVideos videoId={video.id} />}
        </aside>

        <div className="pt-watch-comments">
          {video.id !== undefined && <CommentSection videoId={video.id} initialCommentCount={video.commentCount} />}
        </div>
      </div>

      {showDeleteModal && (
        <>
          <div
            className="modal fade show d-block"
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-video-modal-title"
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content">
                <div className="modal-header">
                  <h2 className="modal-title h5" id="delete-video-modal-title">
                    {t('video.deleteTitle')}
                  </h2>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label={t('video.close')}
                    disabled={isDeleting}
                    onClick={() => {
                      if (!isDeleting) {
                        setShowDeleteModal(false);
                        setDeleteError(null);
                      }
                    }}
                  />
                </div>
                <div className="modal-body">
                  {deleteError && (
                    <div className="alert alert-danger" role="alert">
                      {deleteError}
                    </div>
                  )}
                  <p className="mb-0">{t('video.deleteConfirm')}</p>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-soft"
                    disabled={isDeleting}
                    onClick={() => {
                      setShowDeleteModal(false);
                      setDeleteError(null);
                    }}
                  >
                    {t('video.cancel')}
                  </button>
                  <button type="button" className="btn btn-danger" disabled={isDeleting} onClick={handleDeleteVideo}>
                    {isDeleting ? t('video.deleting') : t('video.delete')}
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" />
        </>
      )}
    </article>
  );
};

export default VideoDetailPage;
