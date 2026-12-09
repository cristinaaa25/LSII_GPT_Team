/**
 * @file playlistService.test.ts
 * @description Jest unit test suite for {@link playlistService}, {@link subscribeLikedVideosChanged},
 * and {@link invalidateLikedVideos}. Verifies HTTP endpoints, query parameters, request payloads,
 * Bearer authorization headers, and event listener subscription/unsubscription lifecycle.
 */

import axios from 'axios';
import { authService } from '../authService';
import { invalidateLikedVideos, playlistService, subscribeLikedVideosChanged } from '../playlistService';

// Mock axios while preserving actual isAxiosError behavior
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

// Typed mock references for HTTP client methods
const mockedGet = axios.get as jest.Mock;
const mockedPost = axios.post as jest.Mock;
const mockedPut = axios.put as jest.Mock;
const mockedDelete = axios.delete as jest.Mock;

describe('playlistService test suite', () => {
  const testAuthToken = 'jwt-token';
  const expectedAuthHeaders = { Authorization: `Bearer ${testAuthToken}` };

  /**
   * Resets all mock call histories and sets a test authentication token before each test.
   */
  beforeEach(() => {
    jest.clearAllMocks();
    authService.setToken(testAuthToken);
  });

  /**
   * Clears the stored authentication token after each test to prevent state leakage.
   */
  afterEach(() => {
    authService.removeToken();
  });

  /**
   * Verifies that fetching the current user's playlists works both without a videoId
   * filter and with a specific videoId query parameter.
   */
  it('fetches my playlists with and without videoId', async () => {
    mockedGet.mockResolvedValue({ data: [] });

    // Request without optional videoId filter
    await playlistService.getMyPlaylists();
    expect(mockedGet).toHaveBeenCalledWith('other/users/me/playlists', {
      params: undefined,
      headers: expectedAuthHeaders,
    });

    // Request with explicit videoId query parameter
    const targetVideoId = 42;
    await playlistService.getMyPlaylists(targetVideoId);
    expect(mockedGet).toHaveBeenCalledWith('other/users/me/playlists', {
      params: { videoId: targetVideoId },
      headers: expectedAuthHeaders,
    });
  });

  /**
   * Verifies CRUD operations on playlists as well as adding and removing videos
   * with expected HTTP verbs, URLs, payloads, and authorization headers.
   */
  it('creates, fetches, renames, deletes playlists, and adds/removes videos', async () => {
    const targetPlaylistId = 2;
    const targetVideoId = 10;

    mockedPost.mockResolvedValueOnce({ data: { id: targetPlaylistId, name: 'Study' } });
    mockedGet.mockResolvedValueOnce({ data: { id: targetPlaylistId, name: 'Study', videos: [] } });
    mockedPut.mockResolvedValue({ data: { id: targetPlaylistId, name: 'Updated' } });
    mockedDelete.mockResolvedValue({ data: { id: targetPlaylistId, containsVideo: false } });

    // Create playlist
    await playlistService.createPlaylist('Study');
    expect(mockedPost).toHaveBeenCalledWith(
      'other/users/me/playlists',
      { name: 'Study' },
      { headers: expectedAuthHeaders }
    );

    // Fetch playlist details
    await playlistService.getPlaylist(targetPlaylistId);
    expect(mockedGet).toHaveBeenCalledWith(`other/playlists/${targetPlaylistId}`, {
      headers: expectedAuthHeaders,
    });

    // Rename playlist
    await playlistService.renamePlaylist(targetPlaylistId, 'Updated');
    expect(mockedPut).toHaveBeenCalledWith(
      `other/playlists/${targetPlaylistId}`,
      { name: 'Updated' },
      { headers: expectedAuthHeaders }
    );

    // Add video to playlist
    await playlistService.addVideo(targetPlaylistId, targetVideoId);
    expect(mockedPut).toHaveBeenCalledWith(`other/playlists/${targetPlaylistId}/videos/${targetVideoId}`, null, {
      headers: expectedAuthHeaders,
    });

    // Remove video from playlist
    await playlistService.removeVideo(targetPlaylistId, targetVideoId);
    expect(mockedDelete).toHaveBeenCalledWith(`other/playlists/${targetPlaylistId}/videos/${targetVideoId}`, {
      headers: expectedAuthHeaders,
    });

    // Delete playlist
    await playlistService.deletePlaylist(targetPlaylistId);
    expect(mockedDelete).toHaveBeenCalledWith(`other/playlists/${targetPlaylistId}`, {
      headers: expectedAuthHeaders,
    });
  });

  /**
   * Verifies paginated liked-videos queries, liked-videos summary retrieval,
   * and subscriber notification/unsubscription behavior on invalidation.
   */
  it('fetches liked videos and summary and notifies subscribers on invalidation', async () => {
    const emptyPageResponse = {
      content: [],
      page: 0,
      size: 12,
      totalElements: 0,
      totalPages: 0,
      last: true,
    };
    const expectedSummary = { videoCount: 2, thumbnail: '10.webp' };

    mockedGet.mockResolvedValueOnce({ data: emptyPageResponse });
    mockedGet.mockResolvedValueOnce({ data: expectedSummary });

    // Fetch page 0 with size 12
    await playlistService.getLikedVideos(0, 12);
    expect(mockedGet).toHaveBeenCalledWith('other/users/me/liked-videos', {
      params: { page: 0, size: 12 },
      headers: expectedAuthHeaders,
    });

    // Fetch liked videos summary
    const summary = await playlistService.getLikedVideosSummary();
    expect(mockedGet).toHaveBeenCalledWith('other/users/me/liked-videos/summary', {
      headers: expectedAuthHeaders,
    });
    expect(summary).toEqual(expectedSummary);

    // Verify listener receives notifications while subscribed and stops after unsubscribe
    const listener = jest.fn();
    const unsubscribe = subscribeLikedVideosChanged(listener);

    invalidateLikedVideos();
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    invalidateLikedVideos();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
