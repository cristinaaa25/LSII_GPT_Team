import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { playlistService, subscribeLikedVideosChanged } from '../services/playlistService';
import { videoService } from '../services/videoService';
import type { PlaylistVideo } from '../types/playlist';
import { errorMsg, renderMessage, type Message } from '../i18n/messages';

export const LIKED_VIDEOS_PAGE_SIZE = 12;

interface UseLikedVideosResult {
  videos: PlaylistVideo[];
  totalVideos: number;
  loading: boolean;
  error: string | null;
  hasMore: boolean;
  loadingMore: boolean;
  loadMoreError: string | null;
  loadMore: () => Promise<void>;
  removeVideo: (videoId: number) => Promise<void>;
  refresh: () => Promise<void>;
}

/** Derived "Liked videos" system playlist: paginated newest-liked first with optimistic unlike + rollback. */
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

  const videosRef = useRef<PlaylistVideo[]>([]);
  videosRef.current = videos;
  const nextPage = useRef(0);
  const loadingMoreRef = useRef(false);
  const removingIdsRef = useRef<Set<number>>(new Set());

  const fetchFirstPage = useCallback(async () => {
    setLoading(true);
    setError(null);
    setLoadMoreError(null);
    try {
      const firstPage = await playlistService.getLikedVideos(0, LIKED_VIDEOS_PAGE_SIZE);
      setVideos(firstPage.content);
      setTotalVideos(firstPage.totalElements);
      setHasMore(!firstPage.last);
      nextPage.current = 1;
    } catch (err) {
      setError(errorMsg(err, 'errors.load.likedVideos'));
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
      const page = await playlistService.getLikedVideos(nextPage.current, LIKED_VIDEOS_PAGE_SIZE);
      nextPage.current += 1;
      setVideos((prev) => {
        const seen = new Set(prev.map((v) => v.id));
        return [...prev, ...page.content.filter((v) => !seen.has(v.id))];
      });
      setTotalVideos(page.totalElements);
      setHasMore(!page.last);
    } catch (err) {
      setLoadMoreError(errorMsg(err, 'errors.load.moreLikedVideos'));
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, []);

  const removeVideo = useCallback(async (videoId: number): Promise<void> => {
    const current = videosRef.current;
    const index = current.findIndex((v) => v.id === videoId);
    if (index === -1 || removingIdsRef.current.has(videoId)) {
      return;
    }
    const removedVideo = current[index];
    removingIdsRef.current.add(videoId);

    setVideos((prev) => prev.filter((v) => v.id !== videoId));
    setTotalVideos((prev) => Math.max(0, prev - 1));

    try {
      await videoService.unlikeVideo(videoId);
    } catch (err) {
      setVideos((prev) => {
        if (prev.some((v) => v.id === videoId)) return prev;
        const next = [...prev];
        next.splice(Math.min(index, next.length), 0, removedVideo);
        return next;
      });
      setTotalVideos((prev) => prev + 1);
      throw err;
    } finally {
      removingIdsRef.current.delete(videoId);
    }
  }, []);

  useEffect(() => {
    void fetchFirstPage();
    return subscribeLikedVideosChanged(() => {
      void fetchFirstPage();
    });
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
