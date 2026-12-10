import { act, renderHook, waitFor } from '@testing-library/react';
import { usePlaylists } from '../usePlaylists';
import { invalidateLikedVideos, playlistService } from '../../services/playlistService';

jest.mock('../../services/playlistService', () => {
  const actual = jest.requireActual('../../services/playlistService');
  return {
    ...actual,
    playlistService: {
      getMyPlaylists: jest.fn(),
      getLikedVideosSummary: jest.fn(),
      createPlaylist: jest.fn(),
      renamePlaylist: jest.fn(),
      deletePlaylist: jest.fn(),
    },
  };
});

const mockedService = playlistService as jest.Mocked<typeof playlistService>;

describe('usePlaylists', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('loads playlists and liked summary and supports create, rename, delete, and invalidation', async () => {
    mockedService.getMyPlaylists.mockResolvedValue([
      {
        id: 1,
        name: 'Watch later',
        watchLater: true,
        videoCount: 1,
        containsVideo: false,
        createdAt: '2026-11-24T10:00:00Z',
      },
    ]);
    mockedService.getLikedVideosSummary.mockResolvedValue({ videoCount: 2, thumbnail: '2.webp' });
    mockedService.createPlaylist.mockResolvedValueOnce({
      id: 2,
      name: 'Study',
      watchLater: false,
      videoCount: 0,
      containsVideo: false,
      createdAt: '2026-11-25T10:00:00Z',
    });
    mockedService.renamePlaylist.mockResolvedValueOnce({
      id: 2,
      name: 'Work',
      watchLater: false,
      videoCount: 0,
      containsVideo: false,
      createdAt: '2026-11-25T10:00:00Z',
    });
    mockedService.deletePlaylist.mockResolvedValueOnce(undefined);

    const { result } = renderHook(() => usePlaylists());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.playlists).toHaveLength(1);
    expect(result.current.likedSummary).toEqual({ videoCount: 2, thumbnail: '2.webp' });

    await act(async () => {
      await result.current.createPlaylist('Study');
    });
    expect(result.current.playlists.map((p) => p.name)).toEqual(['Watch later', 'Study']);

    await act(async () => {
      await result.current.renamePlaylist(2, 'Work');
    });
    expect(result.current.playlists.map((p) => p.name)).toEqual(['Watch later', 'Work']);

    await act(async () => {
      await result.current.deletePlaylist(2);
    });
    expect(result.current.playlists.map((p) => p.name)).toEqual(['Watch later']);

    mockedService.getLikedVideosSummary.mockResolvedValueOnce({ videoCount: 3, thumbnail: '3.webp' });
    act(() => {
      invalidateLikedVideos();
    });
    await waitFor(() => expect(result.current.likedSummary).toEqual({ videoCount: 3, thumbnail: '3.webp' }));
  });

  it('exposes load errors', async () => {
    mockedService.getMyPlaylists.mockRejectedValueOnce(new Error('Network down'));
    mockedService.getLikedVideosSummary.mockResolvedValueOnce({ videoCount: 0, thumbnail: null });

    const { result } = renderHook(() => usePlaylists());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Failed to load playlists');
  });
});
