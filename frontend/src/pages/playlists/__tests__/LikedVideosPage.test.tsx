/**
 * @file LikedVideosPage.test.tsx
 * @description Integration test suite for {@link LikedVideosPage} and its routing behavior inside
 * {@link AppContent}. Covers loading/error/retry states, empty catalog prompt, paginated list
 * rendering, "Play all" and "Load more" actions, optimistic removal and rollback with toast alerts,
 * and verification that `/playlists/liked` queries `/users/me/liked-videos` rather than `/playlists/liked`.
 */

import type React from 'react';
import { act, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LikedVideosPage from '../LikedVideosPage';
import { AppContent } from '../../../App';
import { AuthContext, AuthContextType } from '../../../context/AuthContext';
import { ThemeProvider } from '../../../context/ThemeProvider';
import { ToastProvider } from '../../../context/ToastProvider';
import { authService } from '../../../services/authService';
import type { PlaylistVideo } from '../../../types/playlist';

// Mock axios while keeping isAxiosError intact for error classification utilities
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

/**
 * Renders a React element wrapped with {@link ToastProvider}.
 *
 * @param {React.ReactElement} ui - Component tree to render.
 */
const renderWithToast = (ui: React.ReactElement) => rtlRender(ui, { wrapper: ToastProvider });

/**
 * Builds a sample {@link PlaylistVideo} fixture for liked-videos tests.
 *
 * @param {number} id - Video identifier.
 * @param {string} [title] - Optional display title override.
 * @returns {PlaylistVideo} Sample liked video entry.
 */
const makeLikedVideo = (id: number, title = `Video ${id}`): PlaylistVideo => ({
  id,
  title,
  author: 'alice',
  duration: 90,
  views: 25,
  thumbnail: `${id}.webp`,
  addedAt: '2026-11-25T10:00:00Z',
});

describe('LikedVideosPage integration test suite', () => {
  const sessionToken = 'jwt';

  /**
   * Resets mocks and configures a valid session token before each test.
   */
  beforeEach(() => {
    jest.clearAllMocks();
    authService.setToken(sessionToken);
  });

  /**
   * Clears the session token after each test.
   */
  afterEach(() => {
    authService.removeToken();
  });

  /**
   * Renders {@link LikedVideosPage} at `/playlists/liked` along with sibling routes used for navigation.
   */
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

  /**
   * Verifies that a failed initial load shows a loading indicator followed by an error alert,
   * and clicking "Try again" retries the request and renders the empty state on recovery.
   */
  it('renders loading and error states and retries', async () => {
    mockedGet.mockRejectedValueOnce(new Error('Network down'));

    renderPage();
    expect(screen.getByRole('status', { name: 'Loading liked videos' })).toBeInTheDocument();

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load liked videos');

    const emptyPageResponse = {
      content: [],
      page: 0,
      size: 12,
      totalElements: 0,
      totalPages: 0,
      last: true,
    };
    mockedGet.mockResolvedValueOnce({ data: emptyPageResponse });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });

    expect(await screen.findByText('Videos you like will appear here')).toBeInTheDocument();
  });

  /**
   * Verifies that an empty liked-videos collection displays the catalog link and omits "Play all".
   */
  it('renders empty state with a link to the catalog', async () => {
    mockedGet.mockResolvedValueOnce({
      data: { content: [], page: 0, size: 12, totalElements: 0, totalPages: 0, last: true },
    });

    renderPage();

    expect(await screen.findByText('Videos you like will appear here')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse videos' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('link', { name: 'Play all' })).not.toBeInTheDocument();
  });

  /**
   * Verifies system playlist metadata (no Rename/Delete buttons), "Play all" target, incremental
   * pagination via "Load more", and optimistic removal via `DELETE /api/videos/{id}/like`.
   */
  it('lists liked videos, supports Play all and Load more, and removes optimistically', async () => {
    const firstPageData = {
      content: [makeLikedVideo(20, 'Newest Like'), makeLikedVideo(10, 'Older Like')],
      page: 0,
      size: 12,
      totalElements: 3,
      totalPages: 2,
      last: false,
    };
    const secondPageData = {
      content: [makeLikedVideo(5, 'Oldest Like')],
      page: 1,
      size: 12,
      totalElements: 3,
      totalPages: 2,
      last: true,
    };

    mockedGet.mockResolvedValueOnce({ data: firstPageData }).mockResolvedValueOnce({ data: secondPageData });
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

    // Load second page of liked videos
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    });
    expect(screen.getByRole('article', { name: 'Oldest Like' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();

    // Optimistic remove calls DELETE /api/videos/{id}/like and updates count
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove from Liked videos: Newest Like' }));
    });
    expect(mockedDelete).toHaveBeenCalledWith('other/videos/20/like', {
      headers: { Authorization: `Bearer ${sessionToken}` },
    });
    expect(screen.queryByRole('article', { name: 'Newest Like' })).not.toBeInTheDocument();
    expect(screen.getByText('(2)')).toBeInTheDocument();
  });

  /**
   * Verifies that a failed unlike request removes the item optimistically first, then restores
   * it in its original position and shows an error toast when the promise rejects.
   */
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
    const labels = articles.map((el) => el.getAttribute('aria-label'));
    expect(labels).toEqual(['Newest Like', 'Older Like']);
    expect(screen.getByText('(2)')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Failed to remove video from Liked videos');
  });

  /**
   * Verifies that navigating to `/playlists/liked` inside {@link AppContent} requests
   * `/users/me/liked-videos` and never hits `/playlists/liked`.
   */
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

    const authenticatedContext: AuthContextType = {
      user: { id: 1, username: 'alice', email: 'alice@example.com' },
      token: sessionToken,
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
          <AuthContext.Provider value={authenticatedContext}>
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
