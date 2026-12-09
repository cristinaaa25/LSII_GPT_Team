import axios from 'axios';
import { getEnv } from '../utils/Env';
import { authService } from './authService';
import type { LikedVideosSummary, PlaylistDetail, PlaylistSummary, PlaylistVideo } from '../types/playlist';
import type { Page } from '../types/video';

type LikedVideosListener = () => void;
const likedVideosListeners = new Set<LikedVideosListener>();

/** Subscribe to notifications when the user's liked videos change elsewhere in the app. */
export const subscribeLikedVideosChanged = (listener: LikedVideosListener): (() => void) => {
  likedVideosListeners.add(listener);
  return () => {
    likedVideosListeners.delete(listener);
  };
};

/** Notify mounted liked-videos views/summaries to refresh without a page reload. */
export const invalidateLikedVideos = (): void => {
  likedVideosListeners.forEach((listener) => listener());
};

const authHeaders = (): Record<string, string> => {
  const token = authService.getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

export const playlistService = {
  getMyPlaylists: async (videoId?: number): Promise<PlaylistSummary[]> => {
    const res = await axios.get<PlaylistSummary[]>(`${getEnv().API_BASE_URL}/users/me/playlists`, {
      params: videoId !== undefined ? { videoId } : undefined,
      headers: authHeaders(),
    });
    return res.data;
  },

  getLikedVideos: async (page: number, size: number): Promise<Page<PlaylistVideo>> => {
    const res = await axios.get<Page<PlaylistVideo>>(`${getEnv().API_BASE_URL}/users/me/liked-videos`, {
      params: { page, size },
      headers: authHeaders(),
    });
    return res.data;
  },

  getLikedVideosSummary: async (): Promise<LikedVideosSummary> => {
    const res = await axios.get<LikedVideosSummary>(`${getEnv().API_BASE_URL}/users/me/liked-videos/summary`, {
      headers: authHeaders(),
    });
    return res.data;
  },

  createPlaylist: async (name: string): Promise<PlaylistSummary> => {
    const res = await axios.post<PlaylistSummary>(
      `${getEnv().API_BASE_URL}/users/me/playlists`,
      { name },
      { headers: authHeaders() }
    );
    return res.data;
  },

  getPlaylist: async (id: number): Promise<PlaylistDetail> => {
    const res = await axios.get<PlaylistDetail>(`${getEnv().API_BASE_URL}/playlists/${id}`, {
      headers: authHeaders(),
    });
    return res.data;
  },

  renamePlaylist: async (id: number, name: string): Promise<PlaylistSummary> => {
    const res = await axios.put<PlaylistSummary>(
      `${getEnv().API_BASE_URL}/playlists/${id}`,
      { name },
      { headers: authHeaders() }
    );
    return res.data;
  },

  deletePlaylist: async (id: number): Promise<void> => {
    await axios.delete(`${getEnv().API_BASE_URL}/playlists/${id}`, {
      headers: authHeaders(),
    });
  },

  addVideo: async (playlistId: number, videoId: number): Promise<PlaylistSummary> => {
    const res = await axios.put<PlaylistSummary>(
      `${getEnv().API_BASE_URL}/playlists/${playlistId}/videos/${videoId}`,
      null,
      { headers: authHeaders() }
    );
    return res.data;
  },

  removeVideo: async (playlistId: number, videoId: number): Promise<PlaylistSummary> => {
    const res = await axios.delete<PlaylistSummary>(
      `${getEnv().API_BASE_URL}/playlists/${playlistId}/videos/${videoId}`,
      { headers: authHeaders() }
    );
    return res.data;
  },
};
