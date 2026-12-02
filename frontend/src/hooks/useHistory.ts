import { useCallback, useEffect, useRef, useState } from 'react';
import { HistoryVideo } from '../types/video';
import { userService } from '../services/userService';
import { useTranslation } from 'react-i18next';
import { errorMsg, renderMessage, type Message } from '../i18n/messages';

export const HISTORY_PAGE_SIZE = 12;

interface UseHistoryResult {
  /** Distinct watched videos loaded so far, most recent view first. */
  videos: HistoryVideo[];
  totalVideos: number;
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  loadingMore: boolean;
  loadMoreError: string | null;
  clearing: boolean;
  clearError: string | null;
  loadMore: () => Promise<void>;
  clearHistory: () => Promise<boolean>;
  refresh: () => Promise<void>;
}

/** Watch history page data: paginated distinct watched videos and clear-history action. */
export const useHistory = (): UseHistoryResult => {
  // Re-render on language changes so stored messages are translated again
  useTranslation();
  const [videos, setVideos] = useState<HistoryVideo[]>([]);
  const [totalVideos, setTotalVideos] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setError] = useState<Message | null>(null);
  const error = renderMessage(errorMessage);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreErrorMessage, setLoadMoreError] = useState<Message | null>(null);
  const loadMoreError = renderMessage(loadMoreErrorMessage);
  const [clearing, setClearing] = useState(false);
  const [clearErrorMessage, setClearError] = useState<Message | null>(null);
  const clearError = renderMessage(clearErrorMessage);

  const nextPage = useRef(0);
  const loadingMoreRef = useRef(false);
  const clearingRef = useRef(false);

  const fetchFirstPage = useCallback(async () => {
    setLoading(true);
    setError(null);
    setLoadMoreError(null);
    setClearError(null);
    try {
      const firstPage = await userService.getMyHistory(0, HISTORY_PAGE_SIZE);
      setVideos(firstPage.content);
      setTotalVideos(firstPage.totalElements);
      setHasMore(!firstPage.last);
      nextPage.current = 1;
    } catch (err) {
      setError(errorMsg(err, 'errors.load.history'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current) {
      return;
    }
    loadingMoreRef.current = true;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await userService.getMyHistory(nextPage.current, HISTORY_PAGE_SIZE);
      nextPage.current += 1;
      // Offset paging can repeat a video if the user watched another one meanwhile
      setVideos((prev) => {
        const seen = new Set(prev.map((v) => v.id));
        return [...prev, ...page.content.filter((v) => !seen.has(v.id))];
      });
      setTotalVideos(page.totalElements);
      setHasMore(!page.last);
    } catch (err) {
      setLoadMoreError(errorMsg(err, 'errors.load.moreHistory'));
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, []);

  const clearHistory = useCallback(async (): Promise<boolean> => {
    if (clearingRef.current) {
      return false;
    }
    clearingRef.current = true;
    setClearing(true);
    setClearError(null);
    try {
      await userService.clearMyHistory();
      setVideos([]);
      setTotalVideos(0);
      setHasMore(false);
      setLoadMoreError(null);
      nextPage.current = 1;
      return true;
    } catch (err) {
      setClearError(errorMsg(err, 'errors.load.clearHistory'));
      return false;
    } finally {
      clearingRef.current = false;
      setClearing(false);
    }
  }, []);

  useEffect(() => {
    void fetchFirstPage();
  }, [fetchFirstPage]);

  return {
    videos,
    totalVideos,
    loading,
    error,
    hasMore,
    loadingMore,
    loadMoreError,
    clearing,
    clearError,
    loadMore,
    clearHistory,
    refresh: fetchFirstPage,
  };
};
