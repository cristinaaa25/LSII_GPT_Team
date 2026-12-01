import { useEffect, useState } from 'react';
import { translateError } from '../i18n/errors';
import { videoService } from '../services/videoService';
import type { VideoSummary } from '../types/video';

interface UseRelatedVideosResult {
  videos: VideoSummary[];
  loading: boolean;
  error: string | null;
}

export function useRelatedVideos(videoId: number | undefined, size = 8): UseRelatedVideosResult {
  const [videos, setVideos] = useState<VideoSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(videoId !== undefined);
  const [error, setError] = useState<string | null>(null);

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
          setError(translateError(err, 'errors.load.relatedVideos'));
          setLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [videoId, size]);

  return { videos, loading, error };
}
