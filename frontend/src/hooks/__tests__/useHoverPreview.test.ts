import { act, renderHook } from '@testing-library/react';
import { useHoverPreview } from '../useHoverPreview';
import { previewCoordinator, PREVIEW_HOVER_DELAY_MS } from '../../utils/preview';
import type { VideoSummary } from '../../types/video';

const makeVideo = (id: number, overrides: Partial<VideoSummary> = {}): VideoSummary => ({
  id,
  title: `Video ${id}`,
  author: 'author',
  duration: 60,
  views: 1,
  thumbnail: `${id}.webp`,
  ...overrides,
});

const mockMatchMedia = (hover: boolean, reducedMotion: boolean) => {
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: (query === '(hover: hover)' && hover) || (query === '(prefers-reduced-motion: reduce)' && reducedMotion),
    media: query,
    onchange: null,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    addListener: jest.fn(),
    removeListener: jest.fn(),
    dispatchEvent: jest.fn(),
  }));
};

describe('useHoverPreview', () => {
  const originalMatchMedia = window.matchMedia;
  let videoElement: HTMLVideoElement;
  let playMock: jest.Mock;
  let pauseMock: jest.Mock;

  const renderPreview = (video: VideoSummary) => {
    const hook = renderHook(({ v }) => useHoverPreview(v), { initialProps: { v: video } });
    // Attach a real <video> element the way a component's ref would
    (hook.result.current.videoRef as { current: HTMLVideoElement | null }).current = videoElement;
    return hook;
  };

  const advance = (ms: number) => {
    act(() => {
      jest.advanceTimersByTime(ms);
    });
  };

  beforeEach(() => {
    jest.useFakeTimers();
    previewCoordinator.reset();
    mockMatchMedia(true, false);
    videoElement = document.createElement('video');
    playMock = jest.fn().mockResolvedValue(undefined);
    pauseMock = jest.fn();
    videoElement.play = playMock;
    videoElement.pause = pauseMock;
  });

  afterEach(() => {
    jest.useRealTimers();
    window.matchMedia = originalMatchMedia;
  });

  it('derives the preview source from the thumbnail and returns null without media', () => {
    expect(renderHook(() => useHoverPreview(makeVideo(1))).result.current.previewSrc).toBe('development/1.mp4');
    expect(renderHook(() => useHoverPreview(makeVideo(2, { thumbnail: null }))).result.current.previewSrc).toBeNull();
  });

  it('plays muted after the hover delay and stops on mouse leave', () => {
    const { result } = renderPreview(makeVideo(1));

    act(() => result.current.onMouseEnter());
    advance(PREVIEW_HOVER_DELAY_MS - 1);
    expect(playMock).not.toHaveBeenCalled();
    expect(result.current.isPreviewVisible).toBe(false);

    advance(1);
    expect(playMock).toHaveBeenCalledTimes(1);
    expect(videoElement.muted).toBe(true);
    expect(result.current.isPreviewVisible).toBe(true);
    expect(previewCoordinator.getActiveId()).toBe(1);

    act(() => result.current.onMouseLeave());
    expect(pauseMock).toHaveBeenCalled();
    expect(result.current.isPreviewVisible).toBe(false);
    expect(previewCoordinator.getActiveId()).toBeNull();
  });

  it('does not start when the mouse leaves before the delay', () => {
    const { result } = renderPreview(makeVideo(1));

    act(() => result.current.onMouseEnter());
    act(() => result.current.onMouseLeave());
    advance(PREVIEW_HOVER_DELAY_MS);

    expect(playMock).not.toHaveBeenCalled();
    expect(previewCoordinator.getActiveId()).toBeNull();
  });

  it('does nothing on hover when there is no preview source', () => {
    const { result } = renderPreview(makeVideo(1, { thumbnail: null }));

    act(() => result.current.onMouseEnter());
    advance(PREVIEW_HOVER_DELAY_MS);

    expect(playMock).not.toHaveBeenCalled();
    expect(previewCoordinator.getActiveId()).toBeNull();
  });

  it.each([
    ['without hover support', false, false],
    ['with reduced motion', true, true],
  ])('does not preview %s', (_label, hover, reducedMotion) => {
    mockMatchMedia(hover, reducedMotion);
    const { result } = renderPreview(makeVideo(1));

    act(() => result.current.onMouseEnter());
    advance(PREVIEW_HOVER_DELAY_MS);

    expect(playMock).not.toHaveBeenCalled();
    expect(result.current.isPreviewVisible).toBe(false);
  });

  it('stops when another preview starts', () => {
    const { result } = renderPreview(makeVideo(1));

    act(() => result.current.onMouseEnter());
    advance(PREVIEW_HOVER_DELAY_MS);
    expect(result.current.isPreviewVisible).toBe(true);

    act(() => previewCoordinator.play(2));
    expect(pauseMock).toHaveBeenCalled();
    expect(result.current.isPreviewVisible).toBe(false);
  });

  it('hides the preview and stops retrying after a media error', () => {
    const { result } = renderPreview(makeVideo(1));

    act(() => result.current.onMouseEnter());
    advance(PREVIEW_HOVER_DELAY_MS);
    act(() => result.current.onVideoError());
    expect(result.current.isPreviewVisible).toBe(false);
    expect(previewCoordinator.getActiveId()).toBeNull();

    playMock.mockClear();
    act(() => result.current.onMouseEnter());
    advance(PREVIEW_HOVER_DELAY_MS);
    expect(playMock).not.toHaveBeenCalled();
  });

  it('gives a different video a fresh chance after an error', () => {
    const { result, rerender } = renderPreview(makeVideo(1));

    act(() => result.current.onVideoError());
    rerender({ v: makeVideo(3) });

    act(() => result.current.onMouseEnter());
    advance(PREVIEW_HOVER_DELAY_MS);
    expect(playMock).toHaveBeenCalledTimes(1);
    expect(previewCoordinator.getActiveId()).toBe(3);
  });

  it('releases the coordinator on unmount', () => {
    const { result, unmount } = renderPreview(makeVideo(1));

    act(() => result.current.onMouseEnter());
    advance(PREVIEW_HOVER_DELAY_MS);
    expect(previewCoordinator.getActiveId()).toBe(1);

    unmount();
    expect(previewCoordinator.getActiveId()).toBeNull();
  });
});
