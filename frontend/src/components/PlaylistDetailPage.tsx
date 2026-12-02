import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useParams } from 'react-router-dom';
import { usePlaylistDetail } from '../hooks/usePlaylistDetail';
import { formatTimeAgo } from '../utils/format';
import VideoCard from './VideoCard';
import Skeleton from './Skeleton';
import EmptyState from './EmptyState';
import Icon from './Icon';
import { errorMsg, msg, renderMessage, type Message } from '../i18n/messages';

/** Protected page showing a private playlist's videos (newest added first) and remove controls. */
export const PlaylistDetailPage: React.FC = () => {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const { playlist, loading, error, notFound, forbidden, removeVideo, renamePlaylist, refresh } = usePlaylistDetail(id);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [actionErrorMessage, setActionError] = useState<Message | null>(null);
  const actionError = renderMessage(actionErrorMessage);
  const [removingIds, setRemovingIds] = useState<Set<number>>(new Set());

  const handleStartRename = () => {
    if (!playlist) return;
    setEditName(playlist.name);
    setActionError(null);
    setEditing(true);
  };

  const handleRenameSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = editName.trim();
    if (!trimmed) {
      setActionError(msg('playlists.nameRequired'));
      return;
    }
    setRenaming(true);
    setActionError(null);
    try {
      await renamePlaylist(trimmed);
      setEditing(false);
    } catch (err) {
      setActionError(errorMsg(err, 'playlists.errors.rename'));
    } finally {
      setRenaming(false);
    }
  };

  const handleRemoveVideo = async (videoId: number) => {
    if (removingIds.has(videoId)) return;
    setRemovingIds((prev) => new Set(prev).add(videoId));
    setActionError(null);
    try {
      await removeVideo(videoId);
    } catch (err) {
      setActionError(errorMsg(err, 'playlists.errors.removeVideo'));
    } finally {
      setRemovingIds((prev) => {
        const next = new Set(prev);
        next.delete(videoId);
        return next;
      });
    }
  };

  if (loading) {
    return <Skeleton label={t('playlistDetail.loading')} variant="cards" />;
  }

  if (forbidden) {
    return (
      <div className="alert alert-danger my-4 text-center" role="alert">
        <h2 className="h4 alert-heading">{t('playlistDetail.forbiddenTitle')}</h2>
        <p className="mb-3">{t('playlistDetail.forbiddenMessage')}</p>
        <Link to="/playlists" className="btn btn-primary">
          {t('playlistDetail.backToPlaylists')}
        </Link>
      </div>
    );
  }

  if (notFound || !playlist) {
    return (
      <div className="alert alert-warning my-4 text-center" role="alert">
        <h2 className="h4 alert-heading">{t('playlistDetail.notFoundTitle')}</h2>
        <p className="mb-3">{t('playlistDetail.notFoundMessage')}</p>
        <Link to="/playlists" className="btn btn-primary">
          {t('playlistDetail.backToPlaylists')}
        </Link>
      </div>
    );
  }

  if (error) {
    return (
      <div className="alert alert-danger my-4 text-center" role="alert">
        <h2 className="h4 alert-heading">{t('playlistDetail.loadErrorTitle')}</h2>
        <p className="mb-3">{error}</p>
        <button type="button" className="btn btn-primary" onClick={() => void refresh()}>
          {t('playlists.tryAgain')}
        </button>
      </div>
    );
  }

  return (
    <div className="playlist-detail-page py-3">
      <div className="mb-3">
        <Link to="/playlists" className="btn btn-ghost btn-sm">
          <Icon name="arrow-left" />
          {t('playlistDetail.backToPlaylists')}
        </Link>
      </div>

      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        {editing ? (
          <form className="d-flex align-items-center gap-2" onSubmit={(e) => void handleRenameSubmit(e)}>
            <div className="pt-input-pill pt-input-pill-sm pt-rename-form">
              <input
                type="text"
                className="form-control form-control-sm"
                aria-label={t('playlistDetail.name')}
                maxLength={100}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                disabled={renaming}
                autoFocus
              />
              <button type="submit" className="btn btn-primary btn-sm" disabled={renaming}>
                <Icon name="check" />
                {renaming ? t('playlists.saving') : t('playlists.save')}
              </button>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={renaming}
              onClick={() => setEditing(false)}
            >
              {t('playlists.cancel')}
            </button>
          </form>
        ) : (
          <div className="d-flex align-items-center gap-2">
            <h1 className="h3 mb-0">{playlist.watchLater ? t('playlists.watchLater') : playlist.name}</h1>
            <span className="text-body-secondary fs-5">({playlist.videos.length})</span>
            {playlist.watchLater && (
              <span className="badge bg-secondary-subtle text-secondary-emphasis">{t('playlists.default')}</span>
            )}
          </div>
        )}

        {!playlist.watchLater && !editing && (
          <button type="button" className="btn btn-soft" onClick={handleStartRename}>
            <Icon name="pencil" />
            {t('playlists.renameButton')}
          </button>
        )}
      </div>

      {actionError && (
        <div className="alert alert-danger py-2" role="alert">
          {actionError}
        </div>
      )}

      {playlist.videos.length === 0 ? (
        <EmptyState
          message={t('playlistDetail.empty')}
          illustration="playlist"
          action={
            <Link to="/" className="btn btn-primary">
              {t('playlistDetail.browse')}
            </Link>
          }
        />
      ) : (
        <section aria-label={t('playlistDetail.videos')}>
          <div className="row row-cols-1 row-cols-sm-2 row-cols-md-3 row-cols-lg-4 g-4">
            {playlist.videos.map((video) => {
              const addedAgo = formatTimeAgo(video.addedAt);
              return (
                <div key={video.id} className="col d-flex flex-column">
                  <VideoCard video={video} />
                  <div className="d-flex justify-content-between align-items-center mt-1 gap-2">
                    <span className="text-body-secondary small">
                      {addedAgo ? t('playlistDetail.added', { ago: addedAgo }) : ''}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost-danger btn-sm"
                      aria-label={t('playlistDetail.removeLabel', { title: video.title })}
                      disabled={removingIds.has(video.id)}
                      onClick={() => void handleRemoveVideo(video.id)}
                    >
                      <Icon name="trash" />
                      {removingIds.has(video.id) ? t('playlistDetail.removing') : t('playlistDetail.remove')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

export default PlaylistDetailPage;
