import { act, fireEvent, render, screen } from '@testing-library/react';
import axios from 'axios';
import { MemoryRouter } from 'react-router-dom';
import RelatedVideos from '../RelatedVideos';
import { previewCoordinator } from '../../../utils/preview';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('RelatedVideos', () => {
  beforeEach(() => {
    mockedAxios.get.mockReset();
  });

  it('renders loading skeleton while fetching related videos', () => {
    mockedAxios.get.mockReturnValue(new Promise(() => {}));

    render(
      <MemoryRouter>
        <RelatedVideos videoId={42} />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Related videos' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading related videos' })).toBeInTheDocument();
  });

  it('renders compact cards with title, author, views, duration, and thumbnail', async () => {
    mockedAxios.get.mockResolvedValueOnce({
      data: [
        { id: 7, title: 'Mountain Bike Trail', author: 'rider', duration: 125, views: 2500, thumbnail: '7.webp' },
        {
          id: 8,
          title: 'Sunset Timelapse',
          author: 'sky watcher',
          duration: null,
          views: 1,
          thumbnail: null,
        },
      ],
    });

    render(
      <MemoryRouter>
        <RelatedVideos videoId={42} />
      </MemoryRouter>
    );

    expect(await screen.findByRole('article', { name: 'Mountain Bike Trail' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mountain Bike Trail' })).toHaveAttribute('href', '/videos/7');
    expect(screen.getByRole('link', { name: 'Author rider' })).toHaveAttribute('href', '/users/rider');
    expect(screen.getByText('2.5K views')).toBeInTheDocument();
    expect(screen.getByLabelText('Duration')).toHaveTextContent('2:05');
    // Bootstrap stretches every direct child of .ratio over the whole thumbnail, so the badge must sit outside it
    expect(screen.getByLabelText('Duration').closest('.ratio')).toBeNull();

    const firstArticle = screen.getByRole('article', { name: 'Mountain Bike Trail' });
    expect(firstArticle.querySelector('img')).toHaveAttribute('src', 'development/7.webp');
    // The thumbnail fills the left side of the card instead of sitting in a vertically centred 16:9 box
    expect(firstArticle.querySelector('img')).toHaveClass('pt-related-thumb-media');
    expect(firstArticle.querySelector('img')?.closest('.ratio')).toBeNull();
    expect(screen.getByLabelText('Duration').closest('.pt-related-thumb')).not.toBeNull();

    const secondArticle = screen.getByRole('article', { name: 'Sunset Timelapse' });
    expect(secondArticle.querySelector('img')).toBeNull();
    // Without thumbnail or videoUrl there is no file to preview
    expect(secondArticle.querySelector('video')).toBeNull();
    expect(screen.getByRole('link', { name: 'Author sky watcher' })).toHaveAttribute('href', '/users/sky%20watcher');
    expect(screen.getByText('1 view')).toBeInTheDocument();

    expect(mockedAxios.get).toHaveBeenCalledWith('other/videos/42/related', { params: { size: 8 } });
  });

  it('renders empty state when no related videos exist', async () => {
    mockedAxios.get.mockResolvedValueOnce({ data: [] });

    render(
      <MemoryRouter>
        <RelatedVideos videoId={42} />
      </MemoryRouter>
    );

    expect(await screen.findByText('No related videos found.')).toBeInTheDocument();
  });

  it('renders error alert when loading related videos fails', async () => {
    mockedAxios.get.mockRejectedValueOnce(new Error('Server down'));

    render(
      <MemoryRouter>
        <RelatedVideos videoId={42} />
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load related videos.');
  });

  describe('hover preview', () => {
    const originalMatchMedia = window.matchMedia;
    let playMock: jest.Mock;
    let pauseMock: jest.Mock;

    const mockMatchMedia = (hover: boolean, reducedMotion = false) => {
      window.matchMedia = jest.fn().mockImplementation((query: string) => ({
        matches:
          (query === '(hover: hover)' && hover) || (query === '(prefers-reduced-motion: reduce)' && reducedMotion),
        media: query,
        onchange: null,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        addListener: jest.fn(),
        removeListener: jest.fn(),
        dispatchEvent: jest.fn(),
      }));
    };

    const advance = (ms: number) => {
      act(() => {
        jest.advanceTimersByTime(ms);
      });
    };

    const renderTwoCards = async () => {
      mockedAxios.get.mockResolvedValueOnce({
        data: [
          { id: 7, title: 'Mountain Bike Trail', author: 'rider', duration: 125, views: 2500, thumbnail: '7.webp' },
          { id: 8, title: 'Sunset Timelapse', author: 'sky', duration: 60, views: 3, thumbnail: '8.webp' },
        ],
      });
      render(
        <MemoryRouter>
          <RelatedVideos videoId={42} />
        </MemoryRouter>
      );
      const first = await screen.findByRole('article', { name: 'Mountain Bike Trail' });
      jest.useFakeTimers();
      return { first, second: screen.getByRole('article', { name: 'Sunset Timelapse' }) };
    };

    beforeEach(() => {
      previewCoordinator.reset();
      mockMatchMedia(true);
      playMock = jest.fn().mockResolvedValue(undefined);
      pauseMock = jest.fn();
      Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: playMock });
      Object.defineProperty(HTMLMediaElement.prototype, 'pause', { configurable: true, value: pauseMock });
    });

    afterEach(() => {
      jest.useRealTimers();
      window.matchMedia = originalMatchMedia;
    });

    it('plays a muted preview after 400 ms of hover and restores the thumbnail on leave', async () => {
      const { first } = await renderTwoCards();
      const video = first.querySelector('video') as HTMLVideoElement;
      expect(video).toHaveAttribute('src', 'development/7.mp4');
      expect(video).toHaveAttribute('preload', 'none');
      expect(video).toHaveClass('d-none');

      fireEvent.mouseEnter(first);
      advance(399);
      expect(playMock).not.toHaveBeenCalled();

      advance(1);
      expect(playMock).toHaveBeenCalledTimes(1);
      expect(video.muted).toBe(true);
      expect(video).not.toHaveClass('d-none');

      fireEvent.mouseLeave(first);
      expect(pauseMock).toHaveBeenCalled();
      expect(video).toHaveClass('d-none');
    });

    it('plays only one related preview at a time', async () => {
      const { first, second } = await renderTwoCards();
      const firstVideo = first.querySelector('video') as HTMLVideoElement;
      const secondVideo = second.querySelector('video') as HTMLVideoElement;

      fireEvent.mouseEnter(first);
      advance(400);
      expect(firstVideo).not.toHaveClass('d-none');

      fireEvent.mouseEnter(second);
      advance(400);
      expect(previewCoordinator.getActiveId()).toBe(8);
      expect(firstVideo).toHaveClass('d-none');
      expect(secondVideo).not.toHaveClass('d-none');
    });

    it('does not preview when reduced motion is preferred', async () => {
      mockMatchMedia(true, true);
      const { first } = await renderTwoCards();

      fireEvent.mouseEnter(first);
      advance(500);

      expect(playMock).not.toHaveBeenCalled();
      expect(first.querySelector('video')).toHaveClass('d-none');
    });

    it('falls back to the placeholder when a related thumbnail image fails to load', async () => {
      const { first } = await renderTwoCards();
      const img = first.querySelector('img') as HTMLImageElement;
      expect(img).toBeInTheDocument();

      fireEvent.error(img);

      expect(first.querySelector('img')).not.toBeInTheDocument();
      expect(first.querySelector('.pt-thumb-placeholder')).toBeInTheDocument();
    });
  });
});
