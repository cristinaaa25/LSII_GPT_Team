import { useEffect, useState } from 'react';
import { videoService } from '../services/videoService';
import type { VideoSummary } from '../types/video';
import { useTranslation } from 'react-i18next';
import { errorMsg, renderMessage, type Message } from '../i18n/messages';

interface UseRelatedVideosResult {
  videos: VideoSummary[];
  loading: boolean;
  error: string | null;
}

export function useRelatedVideos(videoId: number | undefined, size = 8): UseRelatedVideosResult {
  // Re-render on language changes so stored messages are translated again
  useTranslation();
  const [videos, setVideos] = useState<VideoSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(videoId !== undefined);
  const [errorMessage, setError] = useState<Message | null>(null);
  const error = renderMessage(errorMessage);

  useEffect(() => {
    if (videoId === undefined) {
      setVideos([]);
      setLoading(false);
      setError(null);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError(null);

    videoService
      .getRelatedVideos(videoId, size)
      .then((data) => {
        if (isMounted) {
          setVideos(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (isMounted) {
          setVideos([]);
          setError(errorMsg(err, 'errors.load.relatedVideos'));
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [videoId, size]);

  return { videos, loading, error };
}
