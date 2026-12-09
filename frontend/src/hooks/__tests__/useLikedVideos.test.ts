import { act, renderHook, waitFor } from '@testing-library/react';
import { invalidateLikedVideos, playlistService } from '../../services/playlistService';
import { videoService } from '../../services/videoService';
import { LIKED_VIDEOS_PAGE_SIZE, useLikedVideos } from '../useLikedVideos';

jest.mock('../../services/playlistService', () => {
  const actual = jest.requireActual('../../services/playlistService');
  return {
    ...actual,
    playlistService: {
      getLikedVideos: jest.fn(),
    },
  };
});

jest.mock('../../services/videoService', () => ({
  videoService: {
    unlikeVideo: jest.fn(),
  },
}));

const mockedPlaylistService = playlistService as jest.Mocked<typeof playlistService>;
const mockedVideoService = videoService as jest.Mocked<typeof videoService>;

const makeVideo = (id: number) => ({
  id,
  title: `Liked ${id}`,
  author: 'alice',
  duration: 45,
  views: 10,
  thumbnail: `${id}.webp`,
  addedAt: '2026-11-25T10:00:00Z',
});

describe('useLikedVideos', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('loads first page, loads more, removes optimistically, and restores on failure', async () => {
    mockedPlaylistService.getLikedVideos
      .mockResolvedValueOnce({
        content: [makeVideo(2), makeVideo(1)],
        page: 0,
        size: LIKED_VIDEOS_PAGE_SIZE,
        totalElements: 3,
        totalPages: 2,
        last: false,
      })
      .mockResolvedValueOnce({
        content: [makeVideo(0)],
        page: 1,
        size: LIKED_VIDEOS_PAGE_SIZE,
        totalElements: 3,
        totalPages: 2,
        last: true,
      });

    const { result } = renderHook(() => useLikedVideos());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.videos.map((v) => v.id)).toEqual([2, 1]);
    expect(result.current.hasMore).toBe(true);

    await act(async () => {
      await result.current.loadMore();
    });
    expect(result.current.videos.map((v) => v.id)).toEqual([2, 1, 0]);
    expect(result.current.hasMore).toBe(false);

    // Successful removal
    mockedVideoService.unlikeVideo.mockResolvedValueOnce({ videoId: 1, likeCount: 0, likedByMe: false });
    await act(async () => {
      await result.current.removeVideo(1);
    });
    expect(mockedVideoService.unlikeVideo).toHaveBeenCalledWith(1);
    expect(result.current.videos.map((v) => v.id)).toEqual([2, 0]);
    expect(result.current.totalVideos).toBe(2);

    // Failed removal restores the video at its original index
    mockedVideoService.unlikeVideo.mockRejectedValueOnce(new Error('Network error'));
    await expect(
      act(async () => {
        await result.current.removeVideo(2);
      })
    ).rejects.toThrow('Network error');
    expect(result.current.videos.map((v) => v.id)).toEqual([2, 0]);
    expect(result.current.totalVideos).toBe(2);
  });

  it('exposes load errors and refreshes on invalidation', async () => {
    mockedPlaylistService.getLikedVideos.mockRejectedValueOnce(new Error('Down'));

    const { result } = renderHook(() => useLikedVideos());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Failed to load liked videos');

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
    await waitFor(() => expect(result.current.videos.map((v) => v.id)).toEqual([5]));
    expect(result.current.error).toBeNull();
  });
});
