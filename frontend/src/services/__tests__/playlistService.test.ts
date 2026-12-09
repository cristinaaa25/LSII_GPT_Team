import axios from 'axios';
import { authService } from '../authService';
import { invalidateLikedVideos, playlistService, subscribeLikedVideosChanged } from '../playlistService';

jest.mock('axios', () => {
  const actualAxios = jest.requireActual('axios');
  return {
    __esModule: true,
    default: {
      get: jest.fn(),
      post: jest.fn(),
      put: jest.fn(),
      delete: jest.fn(),
      isAxiosError: actualAxios.isAxiosError,
    },
    isAxiosError: actualAxios.isAxiosError,
  };
});

const mockedGet = axios.get as jest.Mock;
const mockedPost = axios.post as jest.Mock;
const mockedPut = axios.put as jest.Mock;
const mockedDelete = axios.delete as jest.Mock;

describe('playlistService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    authService.setToken('jwt-token');
  });

  afterEach(() => {
    authService.removeToken();
  });

  it('fetches my playlists with and without videoId', async () => {
    mockedGet.mockResolvedValue({ data: [] });

    await playlistService.getMyPlaylists();
    expect(mockedGet).toHaveBeenCalledWith('other/users/me/playlists', {
      params: undefined,
      headers: { Authorization: 'Bearer jwt-token' },
    });

    await playlistService.getMyPlaylists(42);
    expect(mockedGet).toHaveBeenCalledWith('other/users/me/playlists', {
      params: { videoId: 42 },
      headers: { Authorization: 'Bearer jwt-token' },
    });
  });

  it('creates, fetches, renames, deletes playlists, and adds/removes videos', async () => {
    mockedPost.mockResolvedValueOnce({ data: { id: 2, name: 'Study' } });
    mockedGet.mockResolvedValueOnce({ data: { id: 2, name: 'Study', videos: [] } });
    mockedPut.mockResolvedValue({ data: { id: 2, name: 'Updated' } });
    mockedDelete.mockResolvedValue({ data: { id: 2, containsVideo: false } });

    await playlistService.createPlaylist('Study');
    expect(mockedPost).toHaveBeenCalledWith(
      'other/users/me/playlists',
      { name: 'Study' },
      { headers: { Authorization: 'Bearer jwt-token' } }
    );

    await playlistService.getPlaylist(2);
    expect(mockedGet).toHaveBeenCalledWith('other/playlists/2', {
      headers: { Authorization: 'Bearer jwt-token' },
    });

    await playlistService.renamePlaylist(2, 'Updated');
    expect(mockedPut).toHaveBeenCalledWith(
      'other/playlists/2',
      { name: 'Updated' },
      { headers: { Authorization: 'Bearer jwt-token' } }
    );

    await playlistService.addVideo(2, 10);
    expect(mockedPut).toHaveBeenCalledWith('other/playlists/2/videos/10', null, {
      headers: { Authorization: 'Bearer jwt-token' },
    });

    await playlistService.removeVideo(2, 10);
    expect(mockedDelete).toHaveBeenCalledWith('other/playlists/2/videos/10', {
      headers: { Authorization: 'Bearer jwt-token' },
    });

    await playlistService.deletePlaylist(2);
    expect(mockedDelete).toHaveBeenCalledWith('other/playlists/2', {
      headers: { Authorization: 'Bearer jwt-token' },
    });
  });

  it('fetches liked videos and summary and notifies subscribers on invalidation', async () => {
    mockedGet.mockResolvedValueOnce({
      data: { content: [], page: 0, size: 12, totalElements: 0, totalPages: 0, last: true },
    });
    mockedGet.mockResolvedValueOnce({ data: { videoCount: 2, thumbnail: '10.webp' } });

    await playlistService.getLikedVideos(0, 12);
    expect(mockedGet).toHaveBeenCalledWith('other/users/me/liked-videos', {
      params: { page: 0, size: 12 },
      headers: { Authorization: 'Bearer jwt-token' },
    });

    const summary = await playlistService.getLikedVideosSummary();
    expect(mockedGet).toHaveBeenCalledWith('other/users/me/liked-videos/summary', {
      headers: { Authorization: 'Bearer jwt-token' },
    });
    expect(summary).toEqual({ videoCount: 2, thumbnail: '10.webp' });

    const listener = jest.fn();
    const unsubscribe = subscribeLikedVideosChanged(listener);
    invalidateLikedVideos();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    invalidateLikedVideos();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
