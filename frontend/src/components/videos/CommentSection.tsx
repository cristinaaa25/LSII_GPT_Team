import React, { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AuthContext } from '../../context/AuthContext';
import { useComments } from '../../hooks/useComments';
import { formatDate, formatNumber } from '../../utils/format';
import Skeleton from '../ui/Skeleton';
import EmptyState from '../ui/EmptyState';
import Icon from '../ui/Icon';
import Avatar from '../ui/Avatar';
import { errorMsg, renderMessage, type Message } from '../../i18n/messages';

export interface CommentSectionProps {
  videoId: number | undefined;
  initialCommentCount?: number;
}

export const CommentSection: React.FC<CommentSectionProps> = ({ videoId, initialCommentCount }) => {
  const { t } = useTranslation();
  const authContext = useContext(AuthContext);
  const isAuthenticated = authContext?.isAuthenticated ?? false;
  const currentUsername = authContext?.user?.username;
  const {
    comments,
    loading,
    error,
    totalElements,
    addedCount,
    hasMore,
    loadMore,
    addComment,
    addReply,
    editComment,
    deleteComment,
    toggleLike,
  } = useComments(videoId);

  const [newCommentText, setNewCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitErrorMessage, setSubmitError] = useState<Message | null>(null);
  const submitError = renderMessage(submitErrorMessage);

  const [replyingToId, setReplyingToId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replySubmitting, setReplySubmitting] = useState(false);
  const [replyErrorMessage, setReplyError] = useState<Message | null>(null);
  const replyError = renderMessage(replyErrorMessage);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editErrorMessage, setEditError] = useState<Message | null>(null);
  const editError = renderMessage(editErrorMessage);

  const [deletingCommentId, setDeletingCommentId] = useState<number | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteErrorMessage, setDeleteError] = useState<Message | null>(null);
  const deleteError = renderMessage(deleteErrorMessage);

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentText.trim()) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      await addComment(newCommentText.trim());
      setNewCommentText('');
    } catch (err: unknown) {
      setSubmitError(errorMsg(err, 'comments.errors.post'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplySubmit = async (e: React.FormEvent, commentId: number) => {
    e.preventDefault();
    if (!replyText.trim()) return;

    setReplySubmitting(true);
    setReplyError(null);
    try {
      await addReply(commentId, replyText.trim());
      setReplyText('');
      setReplyingToId(null);
    } catch (err: unknown) {
      setReplyError(errorMsg(err, 'comments.errors.reply'));
    } finally {
      setReplySubmitting(false);
    }
  };

  const handleLike = async (commentId: number) => {
    if (!isAuthenticated) return;
    try {
      await toggleLike(commentId);
    } catch {
      // Like errors fail silently
    }
  };

  const handleStartEdit = (id: number, currentText: string) => {
    setEditingId(id);
    setEditText(currentText);
    setEditError(null);
    setReplyingToId(null);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditText('');
    setEditError(null);
  };

  const handleEditSubmit = async (e: React.FormEvent, commentId: number) => {
    e.preventDefault();
    if (!editText.trim()) return;

    setEditSubmitting(true);
    setEditError(null);
    try {
      await editComment(commentId, editText.trim());
      setEditingId(null);
      setEditText('');
    } catch (err: unknown) {
      setEditError(errorMsg(err, 'comments.errors.update', { byStatus: { 403: 'comments.errors.forbidden' } }));
    } finally {
      setEditSubmitting(false);
    }
  };

  const handlePromptDelete = (commentId: number) => {
    setDeletingCommentId(commentId);
    setDeleteError(null);
  };

  const handleCancelDelete = () => {
    if (!deleteSubmitting) {
      setDeletingCommentId(null);
      setDeleteError(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (deletingCommentId === null) return;
    setDeleteSubmitting(true);
    setDeleteError(null);
    try {
      await deleteComment(deletingCommentId);
      setDeletingCommentId(null);
    } catch (err: unknown) {
      setDeleteError(errorMsg(err, 'comments.errors.delete', { byStatus: { 403: 'comments.errors.forbidden' } }));
    } finally {
      setDeleteSubmitting(false);
    }
  };

  // The video's commentCount includes replies, while totalElements only counts root comments:
  // prefer the former so the heading does not change once the first page loads
  const displayCount = Math.max(
    0,
    initialCommentCount !== undefined ? initialCommentCount + addedCount : totalElements
  );

  return (
    <section className="mt-4 pt-3 border-top" aria-label={t('comments.section')}>
      <div className="d-flex align-items-center justify-content-between mb-3">
        <h2 className="h5 mb-0">{t('comments.heading', { value: formatNumber(displayCount) })}</h2>
      </div>

      {isAuthenticated ? (
        <form onSubmit={handleSubmitComment} className="mb-4" aria-label={t('comments.addForm')}>
          <div className="mb-2">
            <textarea
              className="form-control"
              rows={3}
              placeholder={t('comments.placeholder')}
              value={newCommentText}
              maxLength={2000}
              onChange={(e) => setNewCommentText(e.target.value)}
              disabled={submitting}
              aria-label={t('comments.addLabel')}
            />
          </div>
          {submitError && <div className="alert alert-danger py-2 small">{submitError}</div>}
          <div className="d-flex justify-content-end">
            <button type="submit" className="btn btn-primary" disabled={submitting || !newCommentText.trim()}>
              {submitting ? t('comments.posting') : t('comments.submit')}
            </button>
          </div>
        </form>
      ) : (
        <div
          className="alert alert-secondary py-3 mb-4 text-center"
          role="region"
          aria-label={t('comments.loginPrompt')}
        >
          <span>{t('comments.please')}</span>
          <Link to="/login" className="alert-link fw-semibold">
            {t('comments.loginToComment')}
          </Link>
          <span>.</span>
        </div>
      )}

      {loading && comments.length === 0 && <Skeleton label={t('comments.loading')} variant="comments" count={3} />}

      {error && (
        <div className="alert alert-danger py-2" role="alert">
          {error}
        </div>
      )}

      {!loading && comments.length === 0 && <EmptyState message={t('comments.empty')} illustration="comments" />}

      <div className="comments-list">
        {comments.map((comment) => {
          const isAuthor = isAuthenticated && currentUsername === comment.author;
          return (
            <article
              key={comment.id}
              className="card p-3 mb-3 border-secondary-subtle"
              aria-label={t('comments.commentBy', { author: comment.author })}
            >
              <header className="d-flex align-items-center gap-2 mb-2">
                <Avatar name={comment.author} size={32} alt="" />
                <span className="fw-bold">{comment.author}</span>
                <span className="text-body-secondary small">{formatDate(comment.createdAt)}</span>
              </header>

              {editingId === comment.id ? (
                <form
                  onSubmit={(e) => handleEditSubmit(e, comment.id)}
                  className="mb-2"
                  aria-label={t('comments.editForm')}
                >
                  <div className="mb-2">
                    <textarea
                      className="form-control form-control-sm"
                      rows={2}
                      value={editText}
                      maxLength={2000}
                      onChange={(e) => setEditText(e.target.value)}
                      disabled={editSubmitting}
                      aria-label={t('comments.editLabel')}
                    />
                  </div>
                  {editError && <div className="alert alert-danger py-1 small">{editError}</div>}
                  <div className="d-flex justify-content-end gap-2">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleCancelEdit}
                      disabled={editSubmitting}
                    >
                      {t('comments.cancel')}
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={editSubmitting || !editText.trim()}
                    >
                      {editSubmitting ? t('comments.saving') : t('comments.save')}
                    </button>
                  </div>
                </form>
              ) : (
                <p className="mb-2" style={{ whiteSpace: 'pre-line' }}>
                  {comment.text}
                </p>
              )}

              {editingId !== comment.id && (
                <footer className="pt-row-actions mb-1">
                  <button
                    type="button"
                    className={`btn btn-sm ${comment.likedByMe ? 'btn-tint' : 'btn-ghost'}`}
                    onClick={() => handleLike(comment.id)}
                    disabled={!isAuthenticated}
                    aria-label={t('comments.likeComment', { author: comment.author })}
                  >
                    <Icon name="thumbs-up" filled={comment.likedByMe} />
                    <span>{comment.likeCount}</span>
                  </button>

                  {isAuthenticated && (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={() => {
                        setReplyingToId(replyingToId === comment.id ? null : comment.id);
                        setReplyText('');
                        setReplyError(null);
                        setEditingId(null);
                      }}
                      aria-label={t('comments.replyTo', { author: comment.author })}
                    >
                      <Icon name="reply" />
                      {t('comments.reply')}
                    </button>
                  )}

                  {isAuthor && (
                    <>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => handleStartEdit(comment.id, comment.text)}
                        aria-label={t('comments.editCommentBy', { author: comment.author })}
                      >
                        <Icon name="pencil" />
                        {t('comments.edit')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost-danger"
                        onClick={() => handlePromptDelete(comment.id)}
                        aria-label={t('comments.deleteCommentBy', { author: comment.author })}
                      >
                        <Icon name="trash" />
                        {t('comments.delete')}
                      </button>
                    </>
                  )}
                </footer>
              )}

              {replyingToId === comment.id && (
                <form
                  onSubmit={(e) => handleReplySubmit(e, comment.id)}
                  className="ms-3 mt-2 mb-3"
                  aria-label={t('comments.replyForm')}
                >
                  <div className="mb-2">
                    <textarea
                      className="form-control form-control-sm"
                      rows={2}
                      placeholder={t('comments.replyPlaceholder')}
                      value={replyText}
                      maxLength={2000}
                      onChange={(e) => setReplyText(e.target.value)}
                      disabled={replySubmitting}
                      aria-label={t('comments.replyLabel')}
                    />
                  </div>
                  {replyError && <div className="alert alert-danger py-1 small">{replyError}</div>}
                  <div className="d-flex justify-content-end gap-2">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setReplyingToId(null);
                        setReplyText('');
                      }}
                      disabled={replySubmitting}
                    >
                      {t('comments.cancel')}
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      disabled={replySubmitting || !replyText.trim()}
                    >
                      {replySubmitting ? t('comments.replying') : t('comments.reply')}
                    </button>
                  </div>
                </form>
              )}

              {comment.replies && comment.replies.length > 0 && (
                <div className="ms-4 ps-3 border-start mt-2" aria-label={t('comments.replies')}>
                  {comment.replies.map((reply) => {
                    const isReplyAuthor = isAuthenticated && currentUsername === reply.author;
                    return (
                      <div
                        key={reply.id}
                        className="py-2 border-bottom border-light-subtle last-no-border"
                        aria-label={t('comments.replyBy', { author: reply.author })}
                      >
                        <div className="d-flex align-items-center gap-2 mb-1">
                          <Avatar name={reply.author} size={24} alt="" />
                          <span className="fw-semibold small">{reply.author}</span>
                          <span className="text-body-secondary small">{formatDate(reply.createdAt)}</span>
                        </div>

                        {editingId === reply.id ? (
                          <form
                            onSubmit={(e) => handleEditSubmit(e, reply.id)}
                            className="mb-2"
                            aria-label={t('comments.editReplyForm')}
                          >
                            <div className="mb-2">
                              <textarea
                                className="form-control form-control-sm"
                                rows={2}
                                value={editText}
                                maxLength={2000}
                                onChange={(e) => setEditText(e.target.value)}
                                disabled={editSubmitting}
                                aria-label={t('comments.editReplyLabel')}
                              />
                            </div>
                            {editError && <div className="alert alert-danger py-1 small">{editError}</div>}
                            <div className="d-flex justify-content-end gap-2">
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={handleCancelEdit}
                                disabled={editSubmitting}
                              >
                                {t('comments.cancel')}
                              </button>
                              <button
                                type="submit"
                                className="btn btn-primary btn-sm"
                                disabled={editSubmitting || !editText.trim()}
                              >
                                {editSubmitting ? t('comments.saving') : t('comments.save')}
                              </button>
                            </div>
                          </form>
                        ) : (
                          <p className="mb-1 small" style={{ whiteSpace: 'pre-line' }}>
                            {reply.text}
                          </p>
                        )}

                        {editingId !== reply.id && (
                          <div className="pt-row-actions">
                            <button
                              type="button"
                              className={`btn btn-sm ${reply.likedByMe ? 'btn-tint' : 'btn-ghost'}`}
                              onClick={() => handleLike(reply.id)}
                              disabled={!isAuthenticated}
                              aria-label={t('comments.likeReply', { author: reply.author })}
                            >
                              <Icon name="thumbs-up" filled={reply.likedByMe} />
                              <span>{reply.likeCount}</span>
                            </button>
                            {isReplyAuthor && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-ghost"
                                  onClick={() => handleStartEdit(reply.id, reply.text)}
                                  aria-label={t('comments.editReplyBy', { author: reply.author })}
                                >
                                  <Icon name="pencil" />
                                  {t('comments.edit')}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-ghost-danger"
                                  onClick={() => handlePromptDelete(reply.id)}
                                  aria-label={t('comments.deleteReplyBy', { author: reply.author })}
                                >
                                  <Icon name="trash" />
                                  {t('comments.delete')}
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {hasMore && (
        <div className="text-center mt-3">
          <button type="button" className="btn btn-soft" onClick={loadMore} disabled={loading}>
            {loading ? t('comments.loadingMore') : t('comments.loadMore')}
          </button>
        </div>
      )}

      {deletingCommentId !== null && (
        <>
          <div
            className="modal fade show d-block"
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-comment-modal-title"
          >
            <div className="modal-dialog modal-dialog-centered">
              <div className="modal-content">
                <div className="modal-header">
                  <h2 className="modal-title h5" id="delete-comment-modal-title">
                    {t('comments.deleteTitle')}
                  </h2>
                  <button
                    type="button"
                    className="btn-close"
                    aria-label={t('comments.close')}
                    disabled={deleteSubmitting}
                    onClick={handleCancelDelete}
                  />
                </div>
                <div className="modal-body">
                  {deleteError && (
                    <div className="alert alert-danger" role="alert">
                      {deleteError}
                    </div>
                  )}
                  <p className="mb-0">{t('comments.deleteConfirm')}</p>
                </div>
                <div className="modal-footer">
                  <button
                    type="button"
                    className="btn btn-soft"
                    disabled={deleteSubmitting}
                    onClick={handleCancelDelete}
                  >
                    {t('comments.cancel')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={deleteSubmitting}
                    onClick={handleConfirmDelete}
                  >
                    {deleteSubmitting ? t('comments.deleting') : t('comments.delete')}
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="modal-backdrop fade show" />
        </>
      )}
    </section>
  );
};

export default CommentSection;
