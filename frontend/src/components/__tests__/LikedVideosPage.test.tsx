import type React from 'react';
import { act, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LikedVideosPage from '../LikedVideosPage';
import { AppContent } from '../../App';
import { AuthContext, AuthContextType } from '../../context/AuthContext';
import { ThemeProvider } from '../../context/ThemeProvider';
import { ToastProvider } from '../../context/ToastProvider';
import { authService } from '../../services/authService';

jest.mock('axios', () => {
  const actualAxios = jest.requireActual('axios');
  return {
    __esModule: true,
    default: {
      get: jest.fn(),
      post: jest.fn(),
      put: jest.fn(),
      delete: jest.fn(),
      isAxiosError: actualAxios.isAxiosError,
    },
    isAxiosError: actualAxios.isAxiosError,
  };
});

const mockedGet = axios.get as jest.Mock;
const mockedDelete = axios.delete as jest.Mock;

const renderWithToast = (ui: React.ReactElement) => rtlRender(ui, { wrapper: ToastProvider });

const makeLikedVideo = (id: number, title = `Video ${id}`) => ({
  id,
  title,
  author: 'alice',
  duration: 90,
  views: 25,
  thumbnail: `${id}.webp`,
  addedAt: '2026-11-25T10:00:00Z',
});

describe('LikedVideosPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    authService.setToken('jwt');
  });

  afterEach(() => {
    authService.removeToken();
  });

  const renderPage = () =>
    renderWithToast(
      <MemoryRouter initialEntries={['/playlists/liked']}>
        <Routes>
          <Route path="/playlists/liked" element={<LikedVideosPage />} />
          <Route path="/playlists" element={<div>All Playlists</div>} />
          <Route path="/videos/:id" element={<div>Watch Video</div>} />
          <Route path="/" element={<div>Catalog Home</div>} />
        </Routes>
      </MemoryRouter>
    );

  it('renders loading and error states and retries', async () => {
    mockedGet.mockRejectedValueOnce(new Error('Network down'));

    renderPage();
    expect(screen.getByRole('status', { name: 'Loading liked videos' })).toBeInTheDocument();

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load liked videos');

    mockedGet.mockResolvedValueOnce({
      data: { content: [], page: 0, size: 12, totalElements: 0, totalPages: 0, last: true },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(await screen.findByText('Videos you like will appear here')).toBeInTheDocument();
  });

  it('renders empty state with a link to the catalog', async () => {
    mockedGet.mockResolvedValueOnce({
      data: { content: [], page: 0, size: 12, totalElements: 0, totalPages: 0, last: true },
    });

    renderPage();

    expect(await screen.findByText('Videos you like will appear here')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse videos' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('link', { name: 'Play all' })).not.toBeInTheDocument();
  });

  it('lists liked videos, supports Play all and Load more, and removes optimistically', async () => {
    mockedGet
      .mockResolvedValueOnce({
        data: {
          content: [makeLikedVideo(20, 'Newest Like'), makeLikedVideo(10, 'Older Like')],
          page: 0,
          size: 12,
          totalElements: 3,
          totalPages: 2,
          last: false,
        },
      })
      .mockResolvedValueOnce({
        data: {
          content: [makeLikedVideo(5, 'Oldest Like')],
          page: 1,
          size: 12,
          totalElements: 3,
          totalPages: 2,
          last: true,
        },
      });
    mockedDelete.mockResolvedValueOnce({ data: { videoId: 20, likeCount: 0, likedByMe: false } });

    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'Liked videos' })).toBeInTheDocument();
    expect(screen.getByText('(3)')).toBeInTheDocument();
    expect(screen.getByText('System')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Rename' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Play all' })).toHaveAttribute('href', '/videos/20');
    expect(screen.getByRole('article', { name: 'Newest Like' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Older Like' })).toBeInTheDocument();

    // Load more
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    });
    expect(screen.getByRole('article', { name: 'Oldest Like' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();

    // Optimistic remove calls DELETE /api/videos/{id}/like
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove from Liked videos: Newest Like' }));
    });
    expect(mockedDelete).toHaveBeenCalledWith('other/videos/20/like', {
      headers: { Authorization: 'Bearer jwt' },
    });
    expect(screen.queryByRole('article', { name: 'Newest Like' })).not.toBeInTheDocument();
    expect(screen.getByText('(2)')).toBeInTheDocument();
  });

  it('restores the row and shows a toast when removing fails', async () => {
    mockedGet.mockResolvedValueOnce({
      data: {
        content: [makeLikedVideo(20, 'Newest Like'), makeLikedVideo(10, 'Older Like')],
        page: 0,
        size: 12,
        totalElements: 2,
        totalPages: 1,
        last: true,
      },
    });

    let rejectUnlike!: (reason?: unknown) => void;
    mockedDelete.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectUnlike = reject;
        })
    );

    renderPage();
    expect(await screen.findByRole('article', { name: 'Newest Like' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Remove from Liked videos: Newest Like' }));
    // Optimistically removed before request resolves/rejects
    expect(screen.queryByRole('article', { name: 'Newest Like' })).not.toBeInTheDocument();
    expect(screen.getByText('(1)')).toBeInTheDocument();

    await act(async () => {
      rejectUnlike(new Error('Network error'));
    });

    // Restored at its original position with error toast
    const articles = await screen.findAllByRole('article');
    expect(articles.map((el) => el.getAttribute('aria-label'))).toEqual(['Newest Like', 'Older Like']);
    expect(screen.getByText('(2)')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to remove video from Liked videos');
  });

  it('route /playlists/liked does not hit GET /api/playlists/liked', async () => {
    mockedGet.mockResolvedValue({
      data: {
        content: [makeLikedVideo(1, 'Seed Video')],
        page: 0,
        size: 12,
        totalElements: 1,
        totalPages: 1,
        last: true,
      },
    });

    const auth: AuthContextType = {
      user: { id: 1, username: 'alice', email: 'alice@example.com' },
      token: 'jwt',
      isAuthenticated: true,
      isLoading: false,
      login: jest.fn(),
      register: jest.fn(),
      loginWithToken: jest.fn(),
      logout: jest.fn(),
    };

    rtlRender(
      <ThemeProvider>
        <ToastProvider>
          <AuthContext.Provider value={auth}>
            <MemoryRouter initialEntries={['/playlists/liked']}>
              <AppContent />
            </MemoryRouter>
          </AuthContext.Provider>
        </ToastProvider>
      </ThemeProvider>
    );

    expect(await screen.findByRole('article', { name: 'Seed Video' })).toBeInTheDocument();
    await waitFor(() => {
      const requestedUrls = mockedGet.mock.calls.map((call) => String(call[0]));
      expect(requestedUrls.some((url) => url.includes('/users/me/liked-videos'))).toBe(true);
      expect(requestedUrls.some((url) => url.includes('/playlists/liked'))).toBe(false);
    });
  });
});
