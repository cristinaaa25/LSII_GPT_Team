import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import type { VideoDetail } from '../types/video';
import { getEnv } from '../utils/Env';
import { authService } from '../services/authService';
import { useTranslation } from 'react-i18next';
import { errorMsg, renderMessage, type Message } from '../i18n/messages';

interface UseVideoDetailReturn {
  video: VideoDetail | null;
  loading: boolean;
  error: string | null;
  notFound: boolean;
  registerView: () => Promise<void>;
  /** Replaces the loaded video, e.g. with the response of a successful metadata edit. */
  replaceVideo: (updated: VideoDetail) => void;
}

const SESSION_VIEW_PREFIX = 'protube_viewed_';

function hasCountedInSession(videoId: string): boolean {
  try {
    if (sessionStorage.getItem(`${SESSION_VIEW_PREFIX}${videoId}`) === 'true') {
      return true;
    }
    const raw = sessionStorage.getItem('protube_viewed_videos');
    if (raw) {
      const list = JSON.parse(raw);
      if (Array.isArray(list) && (list.includes(videoId) || list.includes(Number(videoId)))) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

function markCountedInSession(videoId: string): void {
  try {
    sessionStorage.setItem(`${SESSION_VIEW_PREFIX}${videoId}`, 'true');
    const raw = sessionStorage.getItem('protube_viewed_videos');
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (!list.includes(videoId)) {
      list.push(videoId);
      sessionStorage.setItem('protube_viewed_videos', JSON.stringify(list));
    }
  } catch {
    // ignore
  }
}

export function useVideoDetail(id: string | undefined): UseVideoDetailReturn {
  // Re-render on language changes so stored messages are translated again
  useTranslation();
  const [video, setVideo] = useState<VideoDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setError] = useState<Message | null>(null);
  const error = renderMessage(errorMessage);
  const [notFound, setNotFound] = useState<boolean>(false);
  // Only the first play on each page load counts as a view (pause/resume must not inflate analytics).
  const viewRegistered = useRef(false);

  useEffect(() => {
    if (!id) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    let isMounted = true;
    viewRegistered.current = false;
    setLoading(true);
    setError(null);
    setNotFound(false);

    const token = authService.getToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    axios
      .get<VideoDetail>(`${getEnv().API_BASE_URL}/videos/${id}`, { headers })
      .then((res) => {
        if (isMounted) {
          setVideo(res.data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        const axiosErr = axios.isAxiosError(err) ? err : null;
        const status = axiosErr?.response?.status ?? (err as { response?: { status?: number } })?.response?.status;
        if (status === 404) {
          setNotFound(true);
        } else {
          setError(errorMsg(err, 'errors.load.video'));
        }
        setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [id]);

  const registerView = useCallback(async () => {
    if (!id || viewRegistered.current) return;
    viewRegistered.current = true;
    try {
      const token = authService.getToken();
      if (!token && hasCountedInSession(id)) {
        return;
      }
      const headers: Record<string, string> = {};
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      await axios.post(`${getEnv().API_BASE_URL}/videos/${id}/views`, null, { headers });
      if (!token) {
        markCountedInSession(id);
      }
      setVideo((prev) => (prev ? { ...prev, views: prev.views + 1 } : prev));
    } catch {
      // view registration failure shouldn't disrupt playback
    }
  }, [id]);

  return { video, loading, error, notFound, registerView, replaceVideo: setVideo };
}
