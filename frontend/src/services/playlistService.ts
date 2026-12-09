/**
 * @file playlistService.ts
 * @description Frontend API client and reactive event bus for managing user playlists,
 * "Watch later", derived "Liked videos" queries/summaries, and video membership actions
 * against the ProTube backend service.
 */

import axios from 'axios';
import { getEnv } from '../utils/Env';
import { authService } from './authService';
import type { LikedVideosSummary, PlaylistDetail, PlaylistSummary, PlaylistVideo } from '../types/playlist';
import type { Page } from '../types/video';

/**
 * Callback signature invoked when liked-videos state changes elsewhere in the application.
 */
type LikedVideosListener = () => void;

/** Registry of active subscribers listening for liked-videos invalidation events. */
const likedVideosListeners = new Set<LikedVideosListener>();

/**
 * Subscribe to notifications when the user's liked videos change elsewhere in the app.
 *
 * @param {LikedVideosListener} listener - Callback invoked whenever liked videos are invalidated.
 * @returns {() => void} Cleanup function that unsubscribes the listener.
 */
export const subscribeLikedVideosChanged = (listener: LikedVideosListener): (() => void) => {
  likedVideosListeners.add(listener);

  // Return unsubscribe closure so mounted components clean up on unmount
  return () => {
    likedVideosListeners.delete(listener);
  };
};

/**
 * Notify mounted liked-videos views/summaries to refresh without a page reload.
 */
export const invalidateLikedVideos = (): void => {
  likedVideosListeners.forEach((registeredListener) => {
    registeredListener();
  });
};

/**
 * Builds an HTTP Authorization header object when a session token is present.
 *
 * @returns {Record<string, string>} Header map containing Bearer token or an empty object.
 */
const authHeaders = (): Record<string, string> => {
  const currentSessionToken = authService.getToken();
  if (!currentSessionToken) {
    return {};
  }
  return { Authorization: `Bearer ${currentSessionToken}` };
};

/**
 * Resolves the configured base API URL from environment settings.
 */
const resolveApiBaseUrl = (): string => {
  const environmentConfig = getEnv();
  return environmentConfig.API_BASE_URL;
};

/**
 * Client service encapsulating playlist and liked-videos REST endpoints.
 */
export const playlistService = {
  /**
   * Fetches the authenticated user's playlists ("Watch later" first), optionally checking
   * whether a given video ID is already included in each playlist.
   *
   * @param {number} [videoId] - Optional video identifier to evaluate membership.
   * @returns {Promise<PlaylistSummary[]>} List of playlist summaries.
   */
  getMyPlaylists: async (videoId?: number): Promise<PlaylistSummary[]> => {
    const apiBaseUrl = resolveApiBaseUrl();
    const requestParams = videoId !== undefined ? { videoId } : undefined;

    const response = await axios.get<PlaylistSummary[]>(`${apiBaseUrl}/users/me/playlists`, {
      params: requestParams,
      headers: authHeaders(),
    });

    return response.data;
  },

  /**
   * Fetches a paginated page of videos liked by the current user, ordered newest like first.
   *
   * @param {number} page - Zero-based page index.
   * @param {number} size - Number of items per page.
   * @returns {Promise<Page<PlaylistVideo>>} Paginated liked videos response.
   */
  getLikedVideos: async (page: number, size: number): Promise<Page<PlaylistVideo>> => {
    const apiBaseUrl = resolveApiBaseUrl();

    const response = await axios.get<Page<PlaylistVideo>>(`${apiBaseUrl}/users/me/liked-videos`, {
      params: { page, size },
      headers: authHeaders(),
    });

    return response.data;
  },

  /**
   * Fetches the summary metadata (total liked count and latest thumbnail) for "Liked videos".
   *
   * @returns {Promise<LikedVideosSummary>} Summary object for the liked videos collection.
   */
  getLikedVideosSummary: async (): Promise<LikedVideosSummary> => {
    const apiBaseUrl = resolveApiBaseUrl();

    const response = await axios.get<LikedVideosSummary>(`${apiBaseUrl}/users/me/liked-videos/summary`, {
      headers: authHeaders(),
    });

    return response.data;
  },

  /**
   * Creates a new custom private playlist for the authenticated user.
   *
   * @param {string} name - Desired playlist name.
   * @returns {Promise<PlaylistSummary>} Summary of the newly created playlist.
   */
  createPlaylist: async (name: string): Promise<PlaylistSummary> => {
    const apiBaseUrl = resolveApiBaseUrl();
    const payload = { name };

    const response = await axios.post<PlaylistSummary>(`${apiBaseUrl}/users/me/playlists`, payload, {
      headers: authHeaders(),
    });

    return response.data;
  },

  /**
   * Fetches full details and video items for a single playlist owned by the user.
   *
   * @param {number} id - Target playlist identifier.
   * @returns {Promise<PlaylistDetail>} Detailed playlist view including its videos.
   */
  getPlaylist: async (id: number): Promise<PlaylistDetail> => {
    const apiBaseUrl = resolveApiBaseUrl();

    const response = await axios.get<PlaylistDetail>(`${apiBaseUrl}/playlists/${id}`, {
      headers: authHeaders(),
    });

    return response.data;
  },

  /**
   * Renames an existing custom playlist owned by the authenticated user.
   *
   * @param {number} id - Target playlist identifier.
   * @param {string} name - Updated playlist name.
   * @returns {Promise<PlaylistSummary>} Updated playlist summary.
   */
  renamePlaylist: async (id: number, name: string): Promise<PlaylistSummary> => {
    const apiBaseUrl = resolveApiBaseUrl();
    const payload = { name };

    const response = await axios.put<PlaylistSummary>(`${apiBaseUrl}/playlists/${id}`, payload, {
      headers: authHeaders(),
    });

    return response.data;
  },

  /**
   * Deletes an existing custom playlist owned by the authenticated user.
   *
   * @param {number} id - Target playlist identifier.
   * @returns {Promise<void>} Resolves once deletion completes.
   */
  deletePlaylist: async (id: number): Promise<void> => {
    const apiBaseUrl = resolveApiBaseUrl();

    await axios.delete(`${apiBaseUrl}/playlists/${id}`, {
      headers: authHeaders(),
    });
  },

  /**
   * Adds a video to a playlist (idempotent on the backend).
   *
   * @param {number} playlistId - Target playlist identifier.
   * @param {number} videoId - Video identifier to add.
   * @returns {Promise<PlaylistSummary>} Updated playlist summary with membership state.
   */
  addVideo: async (playlistId: number, videoId: number): Promise<PlaylistSummary> => {
    const apiBaseUrl = resolveApiBaseUrl();

    const response = await axios.put<PlaylistSummary>(`${apiBaseUrl}/playlists/${playlistId}/videos/${videoId}`, null, {
      headers: authHeaders(),
    });

    return response.data;
  },

  /**
   * Removes a video from a playlist (idempotent on the backend).
   *
   * @param {number} playlistId - Target playlist identifier.
   * @param {number} videoId - Video identifier to remove.
   * @returns {Promise<PlaylistSummary>} Updated playlist summary with updated count.
   */
  removeVideo: async (playlistId: number, videoId: number): Promise<PlaylistSummary> => {
    const apiBaseUrl = resolveApiBaseUrl();

    const response = await axios.delete<PlaylistSummary>(`${apiBaseUrl}/playlists/${playlistId}/videos/${videoId}`, {
      headers: authHeaders(),
    });

    return response.data;
  },
};
