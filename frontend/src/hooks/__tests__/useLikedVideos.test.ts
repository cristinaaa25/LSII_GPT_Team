/**
 * @file useLikedVideos.test.ts
 * @description React Testing Library hook test suite for {@link useLikedVideos}, covering
 * initial page loading, incremental pagination via {@code loadMore}, optimistic video removal,
 * index-preserving rollback when unliking fails, load error handling, and automatic refresh
 * upon {@link invalidateLikedVideos} events.
 */

import { act, renderHook, waitFor } from '@testing-library/react';
import { invalidateLikedVideos, playlistService } from '../../services/playlistService';
import { videoService } from '../../services/videoService';
import { LIKED_VIDEOS_PAGE_SIZE, useLikedVideos } from '../useLikedVideos';
import type { PlaylistVideo } from '../../types/playlist';

// Mock playlistService while preserving actual event subscription/invalidation helpers
jest.mock('../../services/playlistService', () => {
  const actual = jest.requireActual('../../services/playlistService');
  return {
    ...actual,
    playlistService: {
      getLikedVideos: jest.fn(),
    },
  };
});

// Mock videoService unlike action
jest.mock('../../services/videoService', () => ({
  videoService: {
    unlikeVideo: jest.fn(),
  },
}));

const mockedPlaylistService = playlistService as jest.Mocked<typeof playlistService>;
const mockedVideoService = videoService as jest.Mocked<typeof videoService>;

/**
 * Builds a deterministic {@link PlaylistVideo} test fixture for a given video ID.
 *
 * @param {number} id - Numeric video identifier.
 * @returns {PlaylistVideo} Sample liked video object.
 */
const makeVideo = (id: number): PlaylistVideo => ({
  id,
  title: `Liked ${id}`,
  author: 'alice',
  duration: 45,
  views: 10,
  thumbnail: `${id}.webp`,
  addedAt: '2026-11-25T10:00:00Z',
});

describe('useLikedVideos hook test suite', () => {
  /**
   * Resets all mock call states and implementations before each hook test.
   */
  beforeEach(() => {
    jest.clearAllMocks();
  });

  /**
   * Verifies multi-page loading, optimistic removal on successful unlike,
   * and restoration of the removed item at its original position when unliking fails.
   */
  it('loads first page, loads more, removes optimistically, and restores on failure', async () => {
    const pageZeroVideos = [makeVideo(2), makeVideo(1)];
    const pageOneVideos = [makeVideo(0)];

    mockedPlaylistService.getLikedVideos
      .mockResolvedValueOnce({
        content: pageZeroVideos,
        page: 0,
        size: LIKED_VIDEOS_PAGE_SIZE,
        totalElements: 3,
        totalPages: 2,
        last: false,
      })
      .mockResolvedValueOnce({
        content: pageOneVideos,
        page: 1,
        size: LIKED_VIDEOS_PAGE_SIZE,
        totalElements: 3,
        totalPages: 2,
        last: true,
      });

    // Step 1: Render hook and wait for initial page load
    const { result } = renderHook(() => useLikedVideos());
    await waitFor(() => expect(result.current.loading).toBe(false));

    const initialIds = result.current.videos.map((item) => item.id);
    expect(initialIds).toEqual([2, 1]);
    expect(result.current.hasMore).toBe(true);

    // Step 2: Load second page and verify appended items and updated hasMore flag
    await act(async () => {
      await result.current.loadMore();
    });

    const expandedIds = result.current.videos.map((item) => item.id);
    expect(expandedIds).toEqual([2, 1, 0]);
    expect(result.current.hasMore).toBe(false);

    // Step 3: Successful removal updates list and total count
    mockedVideoService.unlikeVideo.mockResolvedValueOnce({
      videoId: 1,
      likeCount: 0,
      likedByMe: false,
    });

    await act(async () => {
      await result.current.removeVideo(1);
    });

    expect(mockedVideoService.unlikeVideo).toHaveBeenCalledWith(1);
    expect(result.current.videos.map((item) => item.id)).toEqual([2, 0]);
    expect(result.current.totalVideos).toBe(2);

    // Step 4: Failed removal restores the video at its original index and rethrows error
    mockedVideoService.unlikeVideo.mockRejectedValueOnce(new Error('Network error'));

    await expect(
      act(async () => {
        await result.current.removeVideo(2);
      })
    ).rejects.toThrow('Network error');

    expect(result.current.videos.map((item) => item.id)).toEqual([2, 0]);
    expect(result.current.totalVideos).toBe(2);
  });

  /**
   * Verifies that initial fetch errors are exposed and subsequently cleared when
   * {@link invalidateLikedVideos} triggers a successful refresh.
   */
  it('exposes load errors and refreshes on invalidation', async () => {
    mockedPlaylistService.getLikedVideos.mockRejectedValueOnce(new Error('Down'));

    const { result } = renderHook(() => useLikedVideos());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Failed to load liked videos');

    // Trigger invalidation event with a resolved first page
    mockedPlaylistService.getLikedVideos.mockResolvedValueOnce({
      content: [makeVideo(5)],
      page: 0,
      size: LIKED_VIDEOS_PAGE_SIZE,
      totalElements: 1,
      totalPages: 1,
      last: true,
    });

    act(() => {
      invalidateLikedVideos();
    });

    await waitFor(() => expect(result.current.videos.map((item) => item.id)).toEqual([5]));
    expect(result.current.error).toBeNull();
  });
});
