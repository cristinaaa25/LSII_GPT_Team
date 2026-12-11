import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PlaylistDetailPage from '../PlaylistDetailPage';
import { usePlaylistDetail } from '../../../hooks/usePlaylistDetail';

jest.mock('../../../hooks/usePlaylistDetail');

const mockedUsePlaylistDetail = usePlaylistDetail as jest.MockedFunction<typeof usePlaylistDetail>;

describe('PlaylistDetailPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  const renderPage = () =>
    render(
      <MemoryRouter initialEntries={['/playlists/5']}>
        <Routes>
          <Route path="/playlists/:id" element={<PlaylistDetailPage />} />
          <Route path="/playlists" element={<div>All Playlists</div>} />
        </Routes>
      </MemoryRouter>
    );

  it('renders loading, forbidden, and not-found states', () => {
    mockedUsePlaylistDetail.mockReturnValue({
      playlist: null,
      loading: true,
      error: null,
      notFound: false,
      forbidden: false,
      removeVideo: jest.fn(),
      renamePlaylist: jest.fn(),
      refresh: jest.fn(),
    });
    const { rerender } = renderPage();
    expect(screen.getByRole('status', { name: 'Loading playlist' })).toBeInTheDocument();

    mockedUsePlaylistDetail.mockReturnValue({
      playlist: null,
      loading: false,
      error: null,
      notFound: false,
      forbidden: true,
      removeVideo: jest.fn(),
      renamePlaylist: jest.fn(),
      refresh: jest.fn(),
    });
    rerender(
      <MemoryRouter initialEntries={['/playlists/5']}>
        <Routes>
          <Route path="/playlists/:id" element={<PlaylistDetailPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Access Denied');

    mockedUsePlaylistDetail.mockReturnValue({
      playlist: null,
      loading: false,
      error: null,
      notFound: true,
      forbidden: false,
      removeVideo: jest.fn(),
      renamePlaylist: jest.fn(),
      refresh: jest.fn(),
    });
    rerender(
      <MemoryRouter initialEntries={['/playlists/5']}>
        <Routes>
          <Route path="/playlists/:id" element={<PlaylistDetailPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Playlist Not Found');
  });

  it('renders videos, empty state, and allows removing a video and renaming custom playlists', async () => {
    const removeVideo = jest.fn().mockResolvedValue(undefined);
    const renamePlaylist = jest.fn().mockResolvedValue(undefined);

    mockedUsePlaylistDetail.mockReturnValue({
      playlist: {
        id: 5,
        name: 'Study',
        watchLater: false,
        createdAt: '2026-11-24T10:00:00Z',
        videos: [
          {
            id: 10,
            title: 'Lecture 1',
            author: 'prof',
            duration: 120,
            views: 40,
            thumbnail: '10.webp',
            addedAt: '2026-11-25T09:00:00Z',
          },
        ],
      },
      loading: false,
      error: null,
      notFound: false,
      forbidden: false,
      removeVideo,
      renamePlaylist,
      refresh: jest.fn(),
    });

    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Study' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Lecture 1' })).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove Lecture 1 from playlist' }));
    });
    expect(removeVideo).toHaveBeenCalledWith(10);

    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    fireEvent.change(screen.getByLabelText('Playlist name'), { target: { value: 'Algorithms' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    });
    await waitFor(() => expect(renamePlaylist).toHaveBeenCalledWith('Algorithms'));
  });

  it('renders Watch later badge, empty state, and hides Rename button', () => {
    mockedUsePlaylistDetail.mockReturnValue({
      playlist: {
        id: 1,
        name: 'Watch later',
        watchLater: true,
        createdAt: '2026-11-24T10:00:00Z',
        videos: [],
      },
      loading: false,
      error: null,
      notFound: false,
      forbidden: false,
      removeVideo: jest.fn(),
      renamePlaylist: jest.fn(),
      refresh: jest.fn(),
    });

    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Watch later' })).toBeInTheDocument();
    expect(screen.getByText('Default')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rename' })).not.toBeInTheDocument();
    expect(screen.getByText('This playlist has no videos yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse videos' })).toBeInTheDocument();
  });

  it('validates blank rename, supports cancel, and shows errors when rename or remove fails', async () => {
    const removeVideo = jest.fn().mockRejectedValueOnce(new Error('Delete failed'));
    const renamePlaylist = jest.fn().mockRejectedValueOnce(new Error('Rename failed'));

    mockedUsePlaylistDetail.mockReturnValue({
      playlist: {
        id: 5,
        name: 'Study',
        watchLater: false,
        createdAt: '2026-11-24T10:00:00Z',
        videos: [
          {
            id: 10,
            title: 'Lecture 1',
            author: 'prof',
            duration: 120,
            views: 40,
            thumbnail: '10.webp',
            addedAt: '2026-11-25T09:00:00Z',
          },
        ],
      },
      loading: false,
      error: null,
      notFound: false,
      forbidden: false,
      removeVideo,
      renamePlaylist,
      refresh: jest.fn(),
    });

    renderPage();

    // Blank rename shows validation message
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    fireEvent.change(screen.getByLabelText('Playlist name'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Playlist name is required');
    expect(renamePlaylist).not.toHaveBeenCalled();

    // Server error during rename is displayed
    fireEvent.change(screen.getByLabelText('Playlist name'), { target: { value: 'New Name' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to rename playlist');

    // Cancel exits rename mode
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByLabelText('Playlist name')).not.toBeInTheDocument();

    // Remove failure shows error alert
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove Lecture 1 from playlist' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to remove video from playlist');
  });

  it('renders load error state and retries on Try again', () => {
    const refresh = jest.fn();
    mockedUsePlaylistDetail.mockReturnValue({
      playlist: {
        id: 5,
        name: 'Study',
        watchLater: false,
        createdAt: '2026-11-24T10:00:00Z',
        videos: [],
      },
      loading: false,
      error: 'Failed to load playlist',
      notFound: false,
      forbidden: false,
      removeVideo: jest.fn(),
      renamePlaylist: jest.fn(),
      refresh,
    });

    renderPage();

    expect(screen.getByRole('alert')).toHaveTextContent('Error Loading Playlist');
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load playlist');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
