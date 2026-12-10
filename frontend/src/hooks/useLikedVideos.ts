/**
 * @file useLikedVideos.ts
 * @description React hook managing paginated retrieval, incremental loading, subscription to
 * cross-view invalidation events, and optimistic removal (unlike with rollback) for the
 * derived "Liked videos" system playlist.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { playlistService, subscribeLikedVideosChanged } from '../services/playlistService';
import { videoService } from '../services/videoService';
import type { PlaylistVideo } from '../types/playlist';
import { errorMsg, renderMessage, type Message } from '../i18n/messages';

/** Default number of liked videos fetched per page request. */
export const LIKED_VIDEOS_PAGE_SIZE = 12;

/**
 * Return contract exposed by {@link useLikedVideos}.
 */
interface UseLikedVideosResult {
  /** Loaded list of liked video entries in newest-first order. */
  videos: PlaylistVideo[];
  /** Total count of liked videos reported by the backend. */
  totalVideos: number;
  /** True while loading the initial page or refreshing the collection. */
  loading: boolean;
  /** Localized error message for initial fetch failures, or null if none. */
  error: string | null;
  /** True when additional pages are available to load. */
  hasMore: boolean;
  /** True while fetching a subsequent page. */
  loadingMore: boolean;
  /** Localized error message for subsequent page fetch failures, or null if none. */
  loadMoreError: string | null;
  /** Fetches and appends the next page of liked videos without duplicating items. */
  loadMore: () => Promise<void>;
  /** Optimistically removes a video from the list and calls unlikeVideo, rolling back on error. */
  removeVideo: (videoId: number) => Promise<void>;
  /** Reloads the first page of liked videos from the server. */
  refresh: () => Promise<void>;
}

/**
 * Derived "Liked videos" system playlist: paginated newest-liked first with optimistic unlike + rollback.
 *
 * @returns {UseLikedVideosResult} State flags, liked video items, and pagination/removal actions.
 */
export const useLikedVideos = (): UseLikedVideosResult => {
  // Re-render on language changes so stored messages are translated again
  useTranslation();

  const [videos, setVideos] = useState<PlaylistVideo[]>([]);
  const [totalVideos, setTotalVideos] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setError] = useState<Message | null>(null);
  const error = renderMessage(errorMessage);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreErrorMessage, setLoadMoreError] = useState<Message | null>(null);
  const loadMoreError = renderMessage(loadMoreErrorMessage);

  // Keep a mutable ref in sync with latest videos state for optimistic rollback calculations
  const videosRef = useRef<PlaylistVideo[]>([]);
  videosRef.current = videos;

  // Track next zero-based page index and concurrency guards across async calls
  const nextPage = useRef(0);
  const loadingMoreRef = useRef(false);
  const removingIdsRef = useRef<Set<number>>(new Set());

  /**
   * Fetches page 0 of liked videos and resets pagination state.
   */
  const fetchFirstPage = useCallback(async () => {
    setLoading(true);
    setError(null);
    setLoadMoreError(null);

    try {
      const firstPage = await playlistService.getLikedVideos(0, LIKED_VIDEOS_PAGE_SIZE);
      const hasAdditionalPages = !firstPage.last;

      setVideos(firstPage.content);
      setTotalVideos(firstPage.totalElements);
      setHasMore(hasAdditionalPages);
      nextPage.current = 1;
    } catch (err) {
      const formattedError = errorMsg(err, 'errors.load.likedVideos');
      setError(formattedError);
    } finally {
      setLoading(false);
    }
  }, []);

  /**
   * Fetches the next page of liked videos and appends deduplicated entries.
   */
  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current) {
      return;
    }

    loadingMoreRef.current = true;
    setLoadingMore(true);
    setLoadMoreError(null);

    try {
      const targetPageIndex = nextPage.current;
      const page = await playlistService.getLikedVideos(targetPageIndex, LIKED_VIDEOS_PAGE_SIZE);
      nextPage.current = targetPageIndex + 1;

      setVideos((prev) => {
        const seenVideoIds = new Set(prev.map((item) => item.id));
        const uniqueIncomingVideos = page.content.filter((item) => !seenVideoIds.has(item.id));
        return [...prev, ...uniqueIncomingVideos];
      });

      setTotalVideos(page.totalElements);
      setHasMore(!page.last);
    } catch (err) {
      const formattedLoadMoreError = errorMsg(err, 'errors.load.moreLikedVideos');
      setLoadMoreError(formattedLoadMoreError);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, []);

  /**
   * Optimistically removes a video from the displayed liked list, persists the unlike request,
   * and restores the item at its original index if the backend call fails.
   *
   * @param {number} videoId - Identifier of the video to unlike/remove.
   */
  const removeVideo = useCallback(async (videoId: number): Promise<void> => {
    const currentVideos = videosRef.current;
    const targetIndex = currentVideos.findIndex((item) => item.id === videoId);
    const alreadyRemoving = removingIdsRef.current.has(videoId);

    if (targetIndex === -1 || alreadyRemoving) {
      return;
    }

    const removedVideoSnapshot = currentVideos[targetIndex];
    removingIdsRef.current.add(videoId);

    // Optimistically update local list and total count before awaiting network response
    setVideos((prev) => prev.filter((item) => item.id !== videoId));
    setTotalVideos((prev) => Math.max(0, prev - 1));

    try {
      await videoService.unlikeVideo(videoId);
    } catch (err) {
      // Roll back optimistic removal if unliking on the server fails
      setVideos((prev) => {
        if (prev.some((item) => item.id === videoId)) {
          return prev;
        }
        const restoredList = [...prev];
        const insertionIndex = Math.min(targetIndex, restoredList.length);
        restoredList.splice(insertionIndex, 0, removedVideoSnapshot);
        return restoredList;
      });
      setTotalVideos((prev) => prev + 1);
      throw err;
    } finally {
      removingIdsRef.current.delete(videoId);
    }
  }, []);

  // Load initial page on mount and re-fetch whenever external liked-videos changes are broadcast
  useEffect(() => {
    void fetchFirstPage();

    const unsubscribe = subscribeLikedVideosChanged(() => {
      void fetchFirstPage();
    });

    return unsubscribe;
  }, [fetchFirstPage]);

  return {
    videos,
    totalVideos,
    loading,
    error,
    hasMore,
    loadingMore,
    loadMoreError,
    loadMore,
    removeVideo,
    refresh: fetchFirstPage,
  };
};
