import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { usePlaylists } from '../../hooks/usePlaylists';
import type { PlaylistSummary } from '../../types/playlist';
import { getEnv } from '../../utils/Env';
import Skeleton from '../../components/ui/Skeleton';
import Icon from '../../components/ui/Icon';
import EmptyState from '../../components/ui/EmptyState';
import { errorMsg, msg, renderMessage, type Message } from '../../i18n/messages';

const resolveThumbnailUrl = (thumbnail: string | null | undefined): string | null => {
  if (!thumbnail) return null;
  const trimmed = thumbnail.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${getEnv().MEDIA_BASE_URL}/${trimmed.replace(/^\//, '')}`;
};

/** Protected page listing the user's private playlists ("Watch later", "Liked videos", then custom lists). */
export const PlaylistsPage: React.FC = () => {
  const { t } = useTranslation();
  const { playlists, likedSummary, loading, error, createPlaylist, renamePlaylist, deletePlaylist, refresh } =
    usePlaylists();

  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createErrorMessage, setCreateError] = useState<Message | null>(null);
  const createError = renderMessage(createErrorMessage);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [actionErrorMessage, setActionError] = useState<Message | null>(null);
  const actionError = renderMessage(actionErrorMessage);

  const [deleteTarget, setDeleteTarget] = useState<PlaylistSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [failedLikedThumb, setFailedLikedThumb] = useState<string | null>(null);
  const likedThumbnailUrl = likedSummary ? resolveThumbnailUrl(likedSummary.thumbnail) : null;

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreateError(msg('playlists.nameRequired'));
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      await createPlaylist(trimmed);
      setNewName('');
    } catch (err) {
      setCreateError(errorMsg(err, 'playlists.errors.create'));
    } finally {
      setCreating(false);
    }
  };

  const handleStartEdit = (playlist: PlaylistSummary) => {
    setEditingId(playlist.id);
    setEditName(playlist.name);
    setActionError(null);
  };

  const handleSaveEdit = async (event: React.FormEvent<HTMLFormElement>, id: number) => {
    event.preventDefault();
    const trimmed = editName.trim();
    if (!trimmed) {
      setActionError(msg('playlists.nameRequired'));
      return;
    }
    setRenaming(true);
    setActionError(null);
    try {
      await renamePlaylist(id, trimmed);
      setEditingId(null);
    } catch (err) {
      setActionError(errorMsg(err, 'playlists.errors.rename'));
    } finally {
      setRenaming(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deletePlaylist(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setActionError(errorMsg(err, 'playlists.errors.delete'));
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return <Skeleton label={t('playlists.loading')} variant="list" />;
  }

  if (error) {
    return (
      <div className="alert alert-danger my-4 text-center" role="alert">
        <h2 className="h4 alert-heading">{t('playlists.loadErrorTitle')}</h2>
        <p className="mb-3">{error}</p>
        <button type="button" className="btn btn-primary" onClick={() => void refresh()}>
          <Icon name="refresh" />
          {t('playlists.tryAgain')}
        </button>
      </div>
    );
  }

  return (
    <div className="playlists-page py-3">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
        <h1 className="h3 mb-0">{t('playlists.title')}</h1>
        <form
          className="pt-input-pill pt-create-form"
          onSubmit={(e) => void handleCreate(e)}
          aria-label={t('playlists.createForm')}
        >
          <input
            type="text"
            className="form-control"
            placeholder={t('playlists.newName')}
            aria-label={t('playlists.newName')}
            maxLength={100}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            disabled={creating}
          />
          <button type="submit" className="btn btn-primary" disabled={creating}>
            <Icon name="plus" />
            {creating ? t('playlists.creating') : t('playlists.newList')}
          </button>
        </form>
      </div>

      {createError && (
        <div className="alert alert-danger py-2" role="alert">
          {createError}
        </div>
      )}

      {actionError && !deleteTarget && (
        <div className="alert alert-danger py-2" role="alert">
          {actionError}
        </div>
      )}

      {playlists.length === 0 && !likedSummary && (
        <EmptyState
          message={t('playlists.empty')}
          description={t('playlists.emptyDescription')}
          illustration="playlist"
        />
      )}

      {(playlists.length > 0 || likedSummary !== null) && (
        <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-3" role="list" aria-label={t('playlists.yours')}>
          {playlists
            .filter((playlist) => playlist.watchLater)
            .map((playlist) => (
              <div key={playlist.id} className="col" role="listitem">
                <div className="card h-100 shadow-sm">
                  <div className="card-body d-flex flex-column justify-content-between gap-3">
                    <div>
                      <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                        <h2 className="h5 card-title mb-0 text-truncate">
                          <Link to={`/playlists/${playlist.id}`} className="text-decoration-none">
                            {t('playlists.watchLater')}
                          </Link>
                        </h2>
                        <span className="badge bg-secondary-subtle text-secondary-emphasis">
                          {t('playlists.default')}
                        </span>
                      </div>
                      <p className="card-text text-body-secondary small mb-0">
                        {t('playlists.videoCount', { count: playlist.videoCount })}
                      </p>
                    </div>

                    <div className="d-flex justify-content-between align-items-center gap-2">
                      <Link to={`/playlists/${playlist.id}`} className="btn btn-tint btn-sm">
                        <Icon name="open" />
                        {t('playlists.open')}
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            ))}

          {likedSummary !== null && (
            <div key="liked-videos" className="col" role="listitem">
              <div className="card h-100 shadow-sm">
                <div className="card-body d-flex flex-column justify-content-between gap-3">
                  <div>
                    <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                      <h2 className="h5 card-title mb-0 text-truncate">
                        <Link
                          to="/playlists/liked"
                          className="text-decoration-none d-inline-flex align-items-center gap-2"
                        >
                          <Icon name="thumbs-up" />
                          <span>{t('playlists.likedVideos')}</span>
                        </Link>
                      </h2>
                      <span className="badge bg-secondary-subtle text-secondary-emphasis d-inline-flex align-items-center gap-1">
                        <Icon name="lock" size={12} />
                        {t('playlists.system')}
                      </span>
                    </div>
                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <p className="card-text text-body-secondary small mb-0">
                        {t('playlists.videoCount', { count: likedSummary.videoCount })}
                      </p>
                      {likedThumbnailUrl && failedLikedThumb !== likedThumbnailUrl && (
                        <img
                          src={likedThumbnailUrl}
                          alt=""
                          className="rounded object-fit-cover flex-shrink-0"
                          width={64}
                          height={36}
                          loading="lazy"
                          onError={() => setFailedLikedThumb(likedThumbnailUrl)}
                        />
                      )}
                    </div>
                  </div>

                  <div className="d-flex justify-content-between align-items-center gap-2">
                    <Link to="/playlists/liked" className="btn btn-tint btn-sm">
                      <Icon name="open" />
                      {t('playlists.open')}
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          )}

          {playlists
            .filter((playlist) => !playlist.watchLater)
            .map((playlist) => (
              <div key={playlist.id} className="col" role="listitem">
                <div className="card h-100 shadow-sm">
                  <div className="card-body d-flex flex-column justify-content-between gap-3">
                    {editingId === playlist.id ? (
                      <form
                        onSubmit={(e) => void handleSaveEdit(e, playlist.id)}
                        className="d-flex align-items-center gap-2"
                      >
                        <div className="pt-input-pill pt-input-pill-sm flex-grow-1">
                          <input
                            type="text"
                            className="form-control form-control-sm"
                            aria-label={t('playlists.rename')}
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
                          onClick={() => setEditingId(null)}
                        >
                          {t('playlists.cancel')}
                        </button>
                      </form>
                    ) : (
                      <div>
                        <div className="d-flex align-items-center justify-content-between gap-2 mb-1">
                          <h2 className="h5 card-title mb-0 text-truncate">
                            <Link to={`/playlists/${playlist.id}`} className="text-decoration-none">
                              {playlist.name}
                            </Link>
                          </h2>
                        </div>
                        <p className="card-text text-body-secondary small mb-0">
                          {t('playlists.videoCount', { count: playlist.videoCount })}
                        </p>
                      </div>
                    )}

                    <div className="d-flex justify-content-between align-items-center gap-2">
                      <Link to={`/playlists/${playlist.id}`} className="btn btn-tint btn-sm">
                        <Icon name="open" />
                        {t('playlists.open')}
                      </Link>
                      {editingId !== playlist.id && (
                        <div className="d-flex gap-1">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleStartEdit(playlist)}
                          >
                            <Icon name="pencil" />
                            {t('playlists.renameButton')}
                          </button>
                          <button
                            type="button"
                            className="btn btn-soft-danger btn-sm"
                            onClick={() => {
                              setActionError(null);
                              setDeleteTarget(playlist);
                            }}
                          >
                            <Icon name="trash" />
                            {t('playlists.delete')}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
        </div>
      )}

      {deleteTarget && (
        <>
          <div
            className="modal fade show d-block"
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-playlist-modal-title"
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content">
                <div className="modal-header">
                  <h2 className="modal-title h5" id="delete-playlist-modal-title">
                    {t('playlists.deleteTitle')}
                  </h2>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label={t('playlists.close')}
                    disabled={deleting}
                    onClick={() => setDeleteTarget(null)}
                  />
                </div>
                <div className="modal-body">
                  {actionError && (
                    <div className="alert alert-danger" role="alert">
                      {actionError}
                    </div>
                  )}
                  <p className="mb-0">
                    {t('playlists.deleteConfirmBefore')}
                    <strong>{deleteTarget.name}</strong>
                    {t('playlists.deleteConfirmAfter')}
                  </p>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-soft"
                    disabled={deleting}
                    onClick={() => setDeleteTarget(null)}
                  >
                    {t('playlists.cancel')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={deleting}
                    onClick={() => void handleConfirmDelete()}
                  >
                    {deleting ? t('playlists.deleting') : t('playlists.confirmDelete')}
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" />
        </>
      )}
    </div>
  );
};

export default PlaylistsPage;
