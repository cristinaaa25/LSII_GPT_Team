import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type { VideoSummary } from '../types/video';
import { canHoverPreview, PREVIEW_HOVER_DELAY_MS, previewCoordinator, resolvePreviewSrc } from '../utils/preview';

export interface UseHoverPreviewResult {
  /** Preview source for the <video> element, or null when none can be derived (render no <video> then). */
  previewSrc: string | null;
  /** Ref to attach to the preview <video> element. */
  videoRef: RefObject<HTMLVideoElement | null>;
  /** True while the preview is playing and has not failed: show the <video> over the thumbnail. */
  isPreviewVisible: boolean;
  /** Attach to the card's onMouseEnter. */
  onMouseEnter: () => void;
  /** Attach to the card's onMouseLeave. */
  onMouseLeave: () => void;
  /** Attach to the <video> onError: the card keeps its thumbnail and stops trying to preview. */
  onVideoError: () => void;
}

const resetToStart = (element: HTMLVideoElement): void => {
  try {
    element.currentTime = 0;
  } catch {
    // Some media states reject seeking; the preview simply restarts where it is
  }
};

/**
 * Muted hover preview shared by the feed cards and the related-video cards.
 *
 * Starts playback after PREVIEW_HOVER_DELAY_MS of hover, only on devices with hover and without reduced motion,
 * and lets the global previewCoordinator stop any other card so only one preview plays at a time.
 */
export function useHoverPreview(video: VideoSummary): UseHoverPreviewResult {
  const previewSrc = resolvePreviewSrc(video);
  const videoId = video.id;

  const videoRef = useRef<HTMLVideoElement>(null);
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isPlayingRef = useRef<boolean>(false);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [hasError, setHasError] = useState<boolean>(false);

  // A different video (or different media) gets a fresh chance to preview
  useEffect(() => {
    setHasError(false);
    isPlayingRef.current = false;
    setIsPlaying(false);
  }, [videoId, video.thumbnail, video.videoUrl]);

  // Stop this card when another one starts; clean up timers and playback on unmount
  useEffect(() => {
    const videoElement = videoRef.current;

    const unsubscribe = previewCoordinator.subscribe((activeId) => {
      if (activeId !== videoId && isPlayingRef.current) {
        isPlayingRef.current = false;
        setIsPlaying(false);
        if (videoRef.current) {
          videoRef.current.pause();
          resetToStart(videoRef.current);
        }
      }
    });

    return () => {
      unsubscribe();

      if (hoverTimeoutRef.current !== null) {
        clearTimeout(hoverTimeoutRef.current);
        hoverTimeoutRef.current = null;
      }

      if (isPlayingRef.current) {
        isPlayingRef.current = false;
        videoElement?.pause();
      }

      if (previewCoordinator.getActiveId() === videoId) {
        previewCoordinator.stop(videoId);
      }
    };
  }, [videoId]);

  const onMouseEnter = useCallback(() => {
    if (hasError || !previewSrc || !canHoverPreview()) {
      return;
    }

    if (hoverTimeoutRef.current !== null) {
      clearTimeout(hoverTimeoutRef.current);
    }

    hoverTimeoutRef.current = setTimeout(() => {
      hoverTimeoutRef.current = null;
      previewCoordinator.play(videoId);
      isPlayingRef.current = true;
      setIsPlaying(true);

      const videoElement = videoRef.current;
      if (videoElement) {
        videoElement.muted = true;
        resetToStart(videoElement);
        const playResult = videoElement.play();
        if (playResult && typeof playResult.catch === 'function') {
          playResult.catch(() => {
            // Autoplay can be rejected by the browser; the thumbnail stays visible underneath
          });
        }
      }
    }, PREVIEW_HOVER_DELAY_MS);
  }, [hasError, previewSrc, videoId]);

  const onMouseLeave = useCallback(() => {
    if (hoverTimeoutRef.current !== null) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }

    if (isPlayingRef.current) {
      isPlayingRef.current = false;
      setIsPlaying(false);
      if (videoRef.current) {
        videoRef.current.pause();
        resetToStart(videoRef.current);
      }
      previewCoordinator.stop(videoId);
    }
  }, [videoId]);

  const onVideoError = useCallback(() => {
    setHasError(true);

    if (isPlayingRef.current) {
      isPlayingRef.current = false;
      setIsPlaying(false);
      videoRef.current?.pause();
      previewCoordinator.stop(videoId);
    }
  }, [videoId]);

  return {
    previewSrc,
    videoRef,
    isPreviewVisible: isPlaying && !hasError,
    onMouseEnter,
    onMouseLeave,
    onVideoError,
  };
}
