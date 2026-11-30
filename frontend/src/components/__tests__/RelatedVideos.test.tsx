import { render, screen } from '@testing-library/react';
import axios from 'axios';
import { MemoryRouter } from 'react-router-dom';
import RelatedVideos from '../RelatedVideos';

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

    const firstArticle = screen.getByRole('article', { name: 'Mountain Bike Trail' });
    expect(firstArticle.querySelector('img')).toHaveAttribute('src', 'development/7.webp');

    const secondArticle = screen.getByRole('article', { name: 'Sunset Timelapse' });
    expect(secondArticle.querySelector('img')).toBeNull();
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
});
