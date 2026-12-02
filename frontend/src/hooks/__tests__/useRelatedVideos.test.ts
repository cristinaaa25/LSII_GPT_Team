import { renderHook, waitFor } from '@testing-library/react';
import { useRelatedVideos } from '../useRelatedVideos';
import { videoService } from '../../services/videoService';
import type { VideoSummary } from '../../types/video';

jest.mock('../../services/videoService', () => ({
  videoService: {
    getRelatedVideos: jest.fn(),
  },
}));

const mockedGetRelated = videoService.getRelatedVideos as jest.Mock;

const sampleRelated: VideoSummary[] = [
  { id: 10, title: 'First related', author: 'alice', duration: 95, views: 1200, thumbnail: '10.webp' },
  { id: 11, title: 'Second related', author: 'bob', duration: 45, views: 300, thumbnail: null },
];

describe('useRelatedVideos', () => {
  beforeEach(() => {
    mockedGetRelated.mockReset();
  });

  it('fetches related videos for the given video id', async () => {
    mockedGetRelated.mockResolvedValueOnce(sampleRelated);

    const { result } = renderHook(() => useRelatedVideos(42, 8));

    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.videos).toEqual(sampleRelated);
    expect(result.current.error).toBeNull();
    expect(mockedGetRelated).toHaveBeenCalledWith(42, 8);
  });

  it('returns empty list without fetching when videoId is undefined', () => {
    const { result } = renderHook(() => useRelatedVideos(undefined));

    expect(result.current.loading).toBe(false);
    expect(result.current.videos).toEqual([]);
    expect(result.current.error).toBeNull();
    expect(mockedGetRelated).not.toHaveBeenCalled();
  });

  it('sets error state when fetching fails', async () => {
    mockedGetRelated.mockRejectedValueOnce(new Error('Network error'));

    const { result } = renderHook(() => useRelatedVideos(42));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.videos).toEqual([]);
    expect(result.current.error).toBe('Failed to load related videos');
  });

  it('refetches when videoId changes and ignores stale responses', async () => {
    let resolveFirst!: (value: VideoSummary[]) => void;
    mockedGetRelated.mockReturnValueOnce(new Promise<VideoSummary[]>((resolve) => (resolveFirst = resolve)));
    mockedGetRelated.mockResolvedValueOnce([sampleRelated[1]]);

    const { result, rerender } = renderHook(({ id }) => useRelatedVideos(id), {
      initialProps: { id: 42 },
    });

    rerender({ id: 99 });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.videos).toEqual([sampleRelated[1]]);

    resolveFirst([sampleRelated[0]]);
    expect(result.current.videos).toEqual([sampleRelated[1]]);
  });
});
