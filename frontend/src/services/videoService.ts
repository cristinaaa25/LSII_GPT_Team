import axios, { AxiosProgressEvent } from 'axios';
import { getEnv } from '../utils/Env';
import { authService } from './authService';
import type { CategoryCount, VideoDetail, VideoLikeResponse, VideoSummary, VideoUpdatePayload } from '../types/video';

export interface UploadVideoPayload {
  file: File;
  title: string;
  description: string;
  tags?: string;
  category?: string;
  thumbnail?: File | null;
}

export const videoService = {
  uploadVideo: async (
    payload: UploadVideoPayload,
    onUploadProgress?: (progressEvent: AxiosProgressEvent) => void
  ): Promise<VideoDetail> => {
    const formData = new FormData();
    formData.append('file', payload.file);
    formData.append('title', payload.title.trim());
    formData.append('description', payload.description.trim());
    if (payload.tags && payload.tags.trim()) {
      formData.append('tags', payload.tags.trim());
    }
    if (payload.category && payload.category.trim()) {
      formData.append('category', payload.category.trim());
    }
    if (payload.thumbnail) {
      formData.append('thumbnail', payload.thumbnail);
    }

    const token = authService.getToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await axios.post<VideoDetail>(`${getEnv().API_BASE_URL}/videos`, formData, {
      headers,
      onUploadProgress,
    });

    return res.data;
  },

  updateVideo: async (id: number, payload: VideoUpdatePayload): Promise<VideoDetail> => {
    const token = authService.getToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await axios.put<VideoDetail>(`${getEnv().API_BASE_URL}/videos/${id}`, payload, { headers });
    return res.data;
  },

  likeVideo: async (id: number): Promise<VideoLikeResponse> => {
    const token = authService.getToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await axios.put<VideoLikeResponse>(`${getEnv().API_BASE_URL}/videos/${id}/like`, {}, { headers });
    return res.data;
  },

  unlikeVideo: async (id: number): Promise<VideoLikeResponse> => {
    const token = authService.getToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await axios.delete<VideoLikeResponse>(`${getEnv().API_BASE_URL}/videos/${id}/like`, { headers });
    return res.data;
  },

  deleteVideo: async (id: number): Promise<void> => {
    const token = authService.getToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    await axios.delete(`${getEnv().API_BASE_URL}/videos/${id}`, { headers });
  },

  getCategories: async (): Promise<CategoryCount[]> => {
    const res = await axios.get<CategoryCount[]>(`${getEnv().API_BASE_URL}/videos/categories`);
    return res.data;
  },

  getRelatedVideos: async (id: number, size = 8): Promise<VideoSummary[]> => {
    const res = await axios.get<VideoSummary[]>(`${getEnv().API_BASE_URL}/videos/${id}/related`, {
      params: { size },
    });
    return Array.isArray(res.data) ? res.data : [];
  },
};
