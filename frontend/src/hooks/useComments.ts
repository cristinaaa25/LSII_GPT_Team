import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { AuthContext } from '../context/AuthContext';
import type { Comment, CommentLikeResponse, CommentsPage } from '../types/comment';
import { authService } from '../services/authService';
import { getEnv } from '../utils/Env';
import { useTranslation } from 'react-i18next';
import { errorMsg, renderMessage, type Message } from '../i18n/messages';

/** Root comments per request (offset pagination: page * size). */
export const COMMENTS_PAGE_SIZE = 10;

interface UseCommentsReturn {
  comments: Comment[];
  loading: boolean;
  error: string | null;
  totalElements: number;
  /** Comments and replies posted in this session, to keep a total count up to date without refetching. */
  addedCount: number;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  addComment: (text: string) => Promise<Comment>;
  addReply: (commentId: number, text: string) => Promise<Comment>;
  editComment: (commentId: number, text: string) => Promise<Comment>;
  deleteComment: (commentId: number) => Promise<void>;
  toggleLike: (commentId: number) => Promise<void>;
  reload: () => Promise<void>;
}

export function useComments(videoId: number | string | undefined): UseCommentsReturn {
  // Re-render on language changes so stored messages are translated again
  useTranslation();
  const [comments, setComments] = useState<Comment[]>([]);
  // Latest comments for callbacks that need to read them without being recreated on every change
  const commentsRef = useRef<Comment[]>(comments);
  useEffect(() => {
    commentsRef.current = comments;
  }, [comments]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setError] = useState<Message | null>(null);
  const error = renderMessage(errorMessage);
  const [page, setPage] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(0);
  const [totalElements, setTotalElements] = useState<number>(0);
  const [addedCount, setAddedCount] = useState<number>(0);
  // Root comments deleted minus root comments posted since the first page was loaded. Deleting moves the
  // following comments one offset back, so the first one of the next page would be skipped.
  const removedRootsRef = useRef(0);

  const authContext = useContext(AuthContext);

  const getAuthHeaders = useCallback((): Record<string, string> => {
    const token = authContext?.token || authService.getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, [authContext?.token]);

  const fetchComments = useCallback(
    async (targetPage = 0, append = false) => {
      if (!videoId) {
        setLoading(false);
        return;
      }
      if (!append) {
        setLoading(true);
        removedRootsRef.current = 0;
      }
      setError(null);
      try {
        const res = await axios.get<CommentsPage>(
          `${getEnv().API_BASE_URL}/videos/${videoId}/comments?page=${targetPage}&size=${COMMENTS_PAGE_SIZE}`,
          { headers: getAuthHeaders() }
        );
        if (append) {
          // Offset pagination shifts after posting or deleting, so skip roots that are already shown
          setComments((prev) => {
            const shown = new Set(prev.map((c) => c.id));
            return [...prev, ...res.data.content.filter((c) => !shown.has(c.id))];
          });
        } else {
          setComments(res.data.content);
        }
        setPage(res.data.page);
        setTotalPages(res.data.totalPages);
        setTotalElements(res.data.totalElements);
      } catch (err: unknown) {
        setError(errorMsg(err, 'comments.errors.load'));
      } finally {
        setLoading(false);
      }
    },
    [videoId, getAuthHeaders]
  );

  useEffect(() => {
    fetchComments(0, false);
  }, [fetchComments]);

  const loadMore = useCallback(async () => {
    if (page < totalPages - 1) {
      // After deleting k roots the next page starts k comments later: read again the page(s) those k comments
      // moved back into (already shown ones are skipped), then the next page
      const shift = removedRootsRef.current;
      if (shift > 0) {
        const firstShifted = Math.max(0, Math.floor(((page + 1) * COMMENTS_PAGE_SIZE - shift) / COMMENTS_PAGE_SIZE));
        for (let p = firstShifted; p <= page; p++) {
          await fetchComments(p, true);
        }
        removedRootsRef.current = 0;
      }
      await fetchComments(page + 1, true);
    }
  }, [fetchComments, page, totalPages]);

  const reload = useCallback(async () => {
    await fetchComments(0, false);
  }, [fetchComments]);

  const addComment = useCallback(
    async (text: string): Promise<Comment> => {
      if (!videoId) throw new Error('Video ID is required');
      const res = await axios.post<Comment>(
        `${getEnv().API_BASE_URL}/videos/${videoId}/comments`,
        { text },
        { headers: getAuthHeaders() }
      );
      setComments((prev) => [res.data, ...prev]);
      removedRootsRef.current -= 1;
      setTotalElements((prev) => prev + 1);
      setAddedCount((prev) => prev + 1);
      return res.data;
    },
    [videoId, getAuthHeaders]
  );

  const addReply = useCallback(
    async (commentId: number, text: string): Promise<Comment> => {
      const res = await axios.post<Comment>(
        `${getEnv().API_BASE_URL}/comments/${commentId}/replies`,
        { text },
        { headers: getAuthHeaders() }
      );
      setComments((prev) =>
        prev.map((c) => {
          if (c.id === commentId) {
            const replies = c.replies ? [...c.replies, res.data] : [res.data];
            return { ...c, replies };
          }
          return c;
        })
      );
      setTotalElements((prev) => prev + 1);
      setAddedCount((prev) => prev + 1);
      return res.data;
    },
    [getAuthHeaders]
  );

  const editComment = useCallback(
    async (commentId: number, text: string): Promise<Comment> => {
      const res = await axios.put<Comment>(
        `${getEnv().API_BASE_URL}/comments/${commentId}`,
        { text },
        { headers: getAuthHeaders() }
      );
      const updated = res.data;
      setComments((prev) =>
        prev.map((c) => {
          if (c.id === commentId) {
            return {
              ...c,
              ...updated,
              replies: updated.replies && updated.replies.length > 0 ? updated.replies : c.replies,
            };
          }
          if (c.replies && c.replies.length > 0) {
            const updatedReplies = c.replies.map((r) => (r.id === commentId ? { ...r, ...updated } : r));
            return { ...c, replies: updatedReplies };
          }
          return c;
        })
      );
      return updated;
    },
    [getAuthHeaders]
  );

  const deleteComment = useCallback(
    async (commentId: number): Promise<void> => {
      await axios.delete(`${getEnv().API_BASE_URL}/comments/${commentId}`, {
        headers: getAuthHeaders(),
      });

      // Counted outside the setComments updater: updaters must be pure because React may run them twice
      // (StrictMode does in development), which would subtract the counters twice.
      const root = commentsRef.current.find((c) => c.id === commentId);
      const removedCount = root ? 1 + (root.replies ? root.replies.length : 0) : 1;
      if (root) removedRootsRef.current += 1;

      setComments((prev) =>
        root
          ? prev.filter((c) => c.id !== commentId)
          : prev.map((c) =>
              c.replies && c.replies.some((r) => r.id === commentId)
                ? { ...c, replies: c.replies.filter((r) => r.id !== commentId) }
                : c
            )
      );
      setTotalElements((te) => Math.max(0, te - removedCount));
      setAddedCount((ac) => ac - removedCount);
    },
    [getAuthHeaders]
  );

  const toggleLike = useCallback(
    async (commentId: number): Promise<void> => {
      // Find current like status
      let currentlyLiked = false;
      for (const root of comments) {
        if (root.id === commentId) {
          currentlyLiked = root.likedByMe;
          break;
        }
        if (root.replies) {
          const reply = root.replies.find((r) => r.id === commentId);
          if (reply) {
            currentlyLiked = reply.likedByMe;
            break;
          }
        }
      }

      const url = `${getEnv().API_BASE_URL}/comments/${commentId}/like`;
      const res = currentlyLiked
        ? await axios.delete<CommentLikeResponse>(url, { headers: getAuthHeaders() })
        : await axios.put<CommentLikeResponse>(url, {}, { headers: getAuthHeaders() });

      const { likeCount, likedByMe } = res.data;

      setComments((prev) =>
        prev.map((c) => {
          if (c.id === commentId) {
            return { ...c, likeCount, likedByMe };
          }
          if (c.replies && c.replies.length > 0) {
            const updatedReplies = c.replies.map((r) => (r.id === commentId ? { ...r, likeCount, likedByMe } : r));
            return { ...c, replies: updatedReplies };
          }
          return c;
        })
      );
    },
    [comments, getAuthHeaders]
  );

  return {
    comments,
    loading,
    error,
    totalElements,
    addedCount,
    hasMore: page < totalPages - 1,
    loadMore,
    addComment,
    addReply,
    editComment,
    deleteComment,
    toggleLike,
    reload,
  };
}
