import type React from 'react';
import { act, fireEvent, render as rtlRender, screen } from '@testing-library/react';
import axios from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import VideoDetailPage from '../VideoDetailPage';
import { AuthContext, AuthContextType } from '../../../context/AuthContext';
import { authService } from '../../../services/authService';
import { subscribeLikedVideosChanged } from '../../../services/playlistService';
import type { VideoDetail } from '../../../types/video';
import { ToastProvider } from '../../../context/ToastProvider';
import i18n from '../../../i18n';

// The page needs the app-level provider; wrap every render in it.
const render = (ui: React.ReactElement) => rtlRender(ui, { wrapper: ToastProvider });

jest.mock('axios', () => {
  const actualAxios = jest.requireActual('axios');
  return {
    __esModule: true,
    default: {
      get: jest.fn(),
      post: jest.fn(),
      put: jest.fn(),
      delete: jest.fn(),
      isAxiosError:
        actualAxios.isAxiosError || ((err: unknown) => Boolean((err as { isAxiosError?: boolean })?.isAxiosError)),
    },
    isAxiosError:
      actualAxios.isAxiosError || ((err: unknown) => Boolean((err as { isAxiosError?: boolean })?.isAxiosError)),
  };
});

const mockedGet = axios.get as jest.Mock;
const mockedPost = axios.post as jest.Mock;
const mockedPut = axios.put as jest.Mock;
const mockedDelete = axios.delete as jest.Mock;

const sampleVideo: VideoDetail = {
  id: 42,
  title: 'Amazing Nature',
  description: 'A beautiful documentary about wildlife.\nEnjoy the views.',
  tags: ['nature', 'wildlife'],
  categories: ['Documentary'],
  author: 'David Attenborough',
  uploadDate: '2024-05-15T12:00:00Z',
  views: 1200,
  likes: 350,
  commentCount: 8,
  videoUrl: '42.mp4',
  thumbnailUrl: '42.webp',
};

const renderWithRoute = (initialPath = '/videos/42') => {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/videos/:id" element={<VideoDetailPage />} />
        <Route path="/" element={<div>Catalog Home</div>} />
      </Routes>
    </MemoryRouter>
  );
};

const mockVideoResponse = (video: VideoDetail = sampleVideo) => {
  mockedGet.mockImplementation((url: string) => {
    if (typeof url === 'string' && url.includes('/comments')) {
      return Promise.resolve({
        data: {
          content: [],
          page: 0,
          size: 10,
          totalElements: video.commentCount || 0,
          totalPages: 1,
          last: true,
        },
      });
    }
    if (typeof url === 'string' && url.includes('/related')) {
      return Promise.resolve({ data: [] });
    }
    return Promise.resolve({ data: video });
  });
};

describe('VideoDetailPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    mockedGet.mockReset();
    mockedPost.mockReset();
    mockedPut.mockReset();
    mockedDelete.mockReset();
    authService.removeToken();
    mockVideoResponse();
  });

  const renderAs = (username: string | null) => {
    if (username) {
      authService.setToken('jwt');
    } else {
      authService.removeToken();
    }
    const auth: AuthContextType = {
      user: username ? { id: 1, username, email: `${username}@example.com` } : null,
      token: username ? 'jwt' : null,
      isAuthenticated: username !== null,
      isLoading: false,
      login: jest.fn(),
      register: jest.fn(),
      loginWithToken: jest.fn(),
      logout: jest.fn(),
    };
    return render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/videos/42']}>
          <Routes>
            <Route path="/videos/:id" element={<VideoDetailPage />} />
            <Route path="/" element={<div>Catalog Home</div>} />
            <Route path="/login" element={<div>Login Page</div>} />
            <Route path="/users/:username" element={<div>User Profile</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    );
  };

  it('shows a loading spinner while fetching video details', () => {
    mockedGet.mockReturnValue(new Promise(() => {}));

    renderWithRoute();

    expect(screen.getByRole('status', { name: 'Loading video' })).toBeInTheDocument();
  });

  it('renders video player and information panel on success', async () => {
    mockedGet.mockResolvedValueOnce({ data: sampleVideo });

    renderWithRoute();

    expect(await screen.findByRole('heading', { level: 1, name: 'Amazing Nature' })).toBeInTheDocument();

    const videoEl = screen.getByLabelText('Amazing Nature') as HTMLVideoElement;
    expect(videoEl).toBeInTheDocument();
    // The themed player replaces the native controls once mounted
    expect(await screen.findByRole('slider', { name: 'Seek' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Video player' })).toBeInTheDocument();
    expect(videoEl.controls).toBe(false);
    expect(videoEl).toHaveAttribute('src', 'development/42.mp4');
    expect(videoEl).toHaveAttribute('poster', 'development/42.webp');

    expect(screen.getByRole('link', { name: 'David Attenborough' })).toHaveAttribute(
      'href',
      '/users/David%20Attenborough'
    );
    expect(screen.getByText('1.2K views')).toBeInTheDocument();
    expect(screen.getByText(/Uploaded on/)).toBeInTheDocument();
    expect(screen.getByText('350 likes')).toBeInTheDocument();

    expect(screen.getByText('Documentary')).toBeInTheDocument();
    expect(screen.getByText('#nature')).toBeInTheDocument();
    expect(screen.getByText('#wildlife')).toBeInTheDocument();

    expect(screen.getByRole('region', { name: 'Description' })).toHaveTextContent(
      'A beautiful documentary about wildlife.'
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Comments (8)' })).toBeInTheDocument();
    expect(screen.getByText(/log in to comment/i)).toBeInTheDocument();
  });

  it('registers a view and updates the view count when video is played', async () => {
    mockedGet.mockResolvedValueOnce({ data: sampleVideo });
    mockedPost.mockResolvedValueOnce({});

    renderWithRoute();

    const videoEl = await screen.findByLabelText('Amazing Nature');
    expect(screen.getByText('1.2K views')).toBeInTheDocument();

    await act(async () => {
      fireEvent.play(videoEl);
    });

    expect(mockedPost).toHaveBeenCalledWith('other/videos/42/views', null, { headers: {} });
    expect(screen.getByText('1.2K views')).toBeInTheDocument();
  });

  it('registers only one view per page load when playback is paused and resumed', async () => {
    mockedGet.mockResolvedValueOnce({ data: sampleVideo });
    mockedPost.mockResolvedValue({});

    renderWithRoute();

    const videoEl = await screen.findByLabelText('Amazing Nature');
    await act(async () => {
      fireEvent.play(videoEl);
      fireEvent.pause(videoEl);
      fireEvent.play(videoEl);
    });

    expect(mockedPost).toHaveBeenCalledTimes(1);
  });

  it('keeps absolute media URLs as-is and does not double-prefix them', async () => {
    mockVideoResponse({
      ...sampleVideo,
      videoUrl: 'https://cdn.example.com/media/42.mp4',
      thumbnailUrl: 'https://cdn.example.com/media/42.webp',
    });

    renderWithRoute();

    const videoEl = await screen.findByLabelText('Amazing Nature');
    expect(videoEl).toHaveAttribute('src', 'https://cdn.example.com/media/42.mp4');
    expect(videoEl).toHaveAttribute('poster', 'https://cdn.example.com/media/42.webp');
  });

  it('has no poster when the video has no thumbnail instead of guessing a file name', async () => {
    mockVideoResponse({ ...sampleVideo, thumbnailUrl: null });

    renderWithRoute();

    const videoEl = await screen.findByLabelText('Amazing Nature');
    expect(videoEl).not.toHaveAttribute('poster');
  });

  it('shows not-found state when API returns 404', async () => {
    mockedGet.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 404, data: { detail: 'Video not found' } },
    });

    renderWithRoute('/videos/999');

    expect(await screen.findByRole('heading', { name: 'Video Not Found' })).toBeInTheDocument();
    expect(
      screen.getByText('The video you are looking for does not exist or may have been removed.')
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
    expect(screen.queryByLabelText('Amazing Nature')).not.toBeInTheDocument();
  });

  it('shows a generic error state on non-404 API errors', async () => {
    mockedGet.mockRejectedValueOnce(new Error('Network Error'));

    renderWithRoute('/videos/error-id');

    expect(await screen.findByRole('heading', { name: 'Could not load video' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Video Not Found' })).not.toBeInTheDocument();
  });

  describe('metadata editing', () => {
    it('shows the Edit button only to the owner', async () => {
      renderAs('David Attenborough');

      expect(await screen.findByRole('button', { name: 'Edit' })).toBeInTheDocument();
    });

    it('hides the Edit button from other users', async () => {
      renderAs('mallory');

      await screen.findByRole('heading', { level: 1, name: 'Amazing Nature' });
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    });

    it('hides the Edit button from anonymous users', async () => {
      renderAs(null);

      await screen.findByRole('heading', { level: 1, name: 'Amazing Nature' });
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    });

    it('shows the saved changes immediately without reloading', async () => {
      mockedPut.mockResolvedValueOnce({
        data: { ...sampleVideo, title: 'Edited Nature', description: 'New text', tags: ['birds'], categories: [] },
      });
      renderAs('David Attenborough');

      fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
      expect(screen.getByRole('form', { name: 'Edit video' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Edited Nature' } });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      });

      expect(mockedPut).toHaveBeenCalledWith(
        'other/videos/42',
        expect.objectContaining({ title: 'Edited Nature' }),
        expect.anything()
      );
      expect(screen.queryByRole('form', { name: 'Edit video' })).not.toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'Edited Nature' })).toBeInTheDocument();
      expect(screen.getByText('#birds')).toBeInTheDocument();
      expect(screen.queryByText('#nature')).not.toBeInTheDocument();
      expect(screen.getByRole('region', { name: 'Description' })).toHaveTextContent('New text');
      expect(screen.getByRole('status')).toHaveTextContent('Changes saved.');
      expect(
        mockedGet.mock.calls.filter(([url]) => !/\/comments|\/playlists|\/related/.test(String(url)))
      ).toHaveLength(1);

      fireEvent.click(screen.getByRole('button', { name: 'Close notification' }));
      expect(screen.queryByText('Changes saved.')).not.toBeInTheDocument();
    });

    it('closes the form without saving on Cancel', async () => {
      renderAs('David Attenborough');

      fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByRole('form', { name: 'Edit video' })).not.toBeInTheDocument();
      expect(mockedPut).not.toHaveBeenCalled();
    });
  });

  describe('author subscription', () => {
    const subscriptionUrl = 'other/users/David%20Attenborough/subscription';

    it('shows the author subscriber count and a Subscribe link to /login for anonymous users', async () => {
      mockVideoResponse({ ...sampleVideo, authorSubscriberCount: 4, subscribedByMe: false });
      renderAs(null);

      expect(await screen.findByText('4 subscribers')).toBeInTheDocument();
      const link = screen.getByRole('link', { name: 'Subscribe' });
      expect(link).toHaveAttribute('href', '/login');
      fireEvent.click(link);
      expect(screen.getByText('Login Page')).toBeInTheDocument();
    });

    it('defaults to 0 subscribers when the response has no channel data', async () => {
      renderAs(null);
      expect(await screen.findByText('0 subscribers')).toBeInTheDocument();
    });

    it('hides the button on your own video', async () => {
      mockVideoResponse({ ...sampleVideo, authorSubscriberCount: 1, subscribedByMe: false });
      renderAs('David Attenborough');

      expect(await screen.findByText('1 subscriber')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Subscribe', exact: true })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Subscribe' })).not.toBeInTheDocument();
    });

    it('subscribes to the author and updates count and state from the response', async () => {
      mockVideoResponse({ ...sampleVideo, authorSubscriberCount: 4, subscribedByMe: false });
      mockedPut.mockResolvedValueOnce({
        data: { username: 'David Attenborough', subscriberCount: 5, subscribedByMe: true },
      });
      renderAs('alice');

      const button = await screen.findByRole('button', { name: 'Subscribe' });
      expect(button).toHaveAttribute('aria-pressed', 'false');
      await act(async () => {
        fireEvent.click(button);
      });

      expect(mockedPut).toHaveBeenCalledWith(subscriptionUrl, null, { headers: { Authorization: 'Bearer jwt' } });
      expect(screen.getByRole('button', { name: 'Subscribed' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText('5 subscribers')).toBeInTheDocument();
      // Likes are untouched
      expect(screen.getByRole('button', { name: 'Like video' })).toHaveTextContent('350 likes');
    });

    it('unsubscribes when already subscribed', async () => {
      mockVideoResponse({ ...sampleVideo, authorSubscriberCount: 1, subscribedByMe: true });
      mockedDelete.mockResolvedValueOnce({
        data: { username: 'David Attenborough', subscriberCount: 0, subscribedByMe: false },
      });
      renderAs('alice');

      const button = await screen.findByRole('button', { name: 'Subscribed' });
      await act(async () => {
        fireEvent.click(button);
      });

      expect(mockedDelete).toHaveBeenCalledWith(subscriptionUrl, { headers: { Authorization: 'Bearer jwt' } });
      expect(screen.getByRole('button', { name: 'Subscribe' })).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByText('0 subscribers')).toBeInTheDocument();
    });

    it('ignores a late response for another author', async () => {
      mockVideoResponse({ ...sampleVideo, authorSubscriberCount: 4, subscribedByMe: false });
      mockedPut.mockResolvedValueOnce({
        data: { username: 'someone else', subscriberCount: 99, subscribedByMe: true },
      });
      renderAs('alice');

      const button = await screen.findByRole('button', { name: 'Subscribe' });
      await act(async () => {
        fireEvent.click(button);
      });

      expect(screen.getByText('4 subscribers')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Subscribe' })).toHaveAttribute('aria-pressed', 'false');
    });

    it('shows an error when subscribing fails', async () => {
      mockVideoResponse({ ...sampleVideo, authorSubscriberCount: 4, subscribedByMe: false });
      mockedPut.mockRejectedValueOnce(new Error('Server down'));
      renderAs('alice');

      const button = await screen.findByRole('button', { name: 'Subscribe' });
      await act(async () => {
        fireEvent.click(button);
      });

      expect(screen.getByRole('alert')).toHaveTextContent('Failed to update subscription');
      expect(screen.getByText('4 subscribers')).toBeInTheDocument();
    });
  });

  describe('video likes', () => {
    it('renders a link to /login with like count for anonymous users', async () => {
      renderAs(null);

      const loginLikeLink = await screen.findByRole('link', { name: 'Log in to like' });
      expect(loginLikeLink).toBeInTheDocument();
      expect(loginLikeLink).toHaveAttribute('href', '/login');
      expect(loginLikeLink).toHaveTextContent('350 likes');
      expect(screen.queryByRole('button', { name: /like video/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { pressed: true })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { pressed: false })).not.toBeInTheDocument();
    });

    it('renders an unpressed like button when authenticated user has not liked the video', async () => {
      mockVideoResponse({ ...sampleVideo, likedByMe: false });
      renderAs('alice');

      const likeButton = await screen.findByRole('button', { name: 'Like video' });
      expect(likeButton).toBeInTheDocument();
      expect(likeButton).toHaveAttribute('aria-pressed', 'false');
      expect(likeButton).toHaveTextContent('350 likes');
      expect(screen.queryByRole('link', { name: 'Log in to like' })).not.toBeInTheDocument();
    });

    it('renders a pressed like button when authenticated user has already liked the video', async () => {
      mockVideoResponse({ ...sampleVideo, likedByMe: true });
      renderAs('alice');

      const likeButton = await screen.findByRole('button', { name: 'Unlike video' });
      expect(likeButton).toBeInTheDocument();
      expect(likeButton).toHaveAttribute('aria-pressed', 'true');
      expect(likeButton).toHaveTextContent('350 likes');
      expect(likeButton).toHaveClass('btn-tint');
      expect(likeButton.querySelector('svg[data-icon="thumbs-up"]')).toHaveAttribute('data-filled', 'true');
    });

    it('optimistically increments count and sets aria-pressed="true" on like', async () => {
      mockVideoResponse({ ...sampleVideo, likedByMe: false, likes: 10 });
      mockedPut.mockResolvedValueOnce({ data: { videoId: 42, likeCount: 11, likedByMe: true } });
      renderAs('alice');

      const likeButton = await screen.findByRole('button', { name: 'Like video' });
      expect(likeButton).toHaveTextContent('10 likes');
      expect(likeButton).toHaveAttribute('aria-pressed', 'false');

      await act(async () => {
        fireEvent.click(likeButton);
      });

      expect(likeButton).toHaveAttribute('aria-pressed', 'true');
      expect(likeButton).toHaveAttribute('aria-label', 'Unlike video');
      expect(likeButton).toHaveTextContent('11 likes');
      expect(mockedPut).toHaveBeenCalledWith(
        'other/videos/42/like',
        {},
        expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer jwt' }) })
      );
    });

    it('ignores clicks while a like request is pending', async () => {
      mockVideoResponse({ ...sampleVideo, likedByMe: false, likes: 10 });
      let resolvePut: (value: unknown) => void = () => {};
      mockedPut.mockReturnValueOnce(new Promise((resolve) => (resolvePut = resolve)));
      renderAs('alice');

      const likeButton = await screen.findByRole('button', { name: 'Like video' });
      await act(async () => {
        fireEvent.click(likeButton);
      });

      expect(likeButton).toBeDisabled();
      await act(async () => {
        fireEvent.click(likeButton);
      });
      expect(mockedPut).toHaveBeenCalledTimes(1);
      expect(mockedDelete).not.toHaveBeenCalled();

      await act(async () => {
        resolvePut({ data: { videoId: 42, likeCount: 11, likedByMe: true } });
      });
      expect(likeButton).toBeEnabled();
      expect(likeButton).toHaveTextContent('11 likes');
    });

    it('optimistically decrements count and sets aria-pressed="false" on unlike', async () => {
      mockVideoResponse({ ...sampleVideo, likedByMe: true, likes: 10 });
      mockedDelete.mockResolvedValueOnce({ data: { videoId: 42, likeCount: 9, likedByMe: false } });
      renderAs('alice');

      const unlikeButton = await screen.findByRole('button', { name: 'Unlike video' });
      expect(unlikeButton).toHaveTextContent('10 likes');
      expect(unlikeButton).toHaveAttribute('aria-pressed', 'true');

      await act(async () => {
        fireEvent.click(unlikeButton);
      });

      expect(unlikeButton).toHaveAttribute('aria-pressed', 'false');
      expect(unlikeButton).toHaveAttribute('aria-label', 'Like video');
      expect(unlikeButton).toHaveTextContent('9 likes');
      expect(mockedDelete).toHaveBeenCalledWith(
        'other/videos/42/like',
        expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer jwt' }) })
      );
    });

    it('rolls back like count and button state on like error and displays error message', async () => {
      mockVideoResponse({ ...sampleVideo, likedByMe: false, likes: 10 });
      mockedPut.mockRejectedValueOnce(new Error('Network connection failed'));
      renderAs('alice');

      const likeButton = await screen.findByRole('button', { name: 'Like video' });
      expect(likeButton).toHaveTextContent('10 likes');

      await act(async () => {
        fireEvent.click(likeButton);
      });

      expect(likeButton).toHaveAttribute('aria-pressed', 'false');
      expect(likeButton).toHaveAttribute('aria-label', 'Like video');
      expect(likeButton).toHaveTextContent('10 likes');

      const errorAlert = screen.getByRole('alert');
      expect(errorAlert).toBeInTheDocument();
      expect(errorAlert).toHaveTextContent('Failed to update like');
    });

    it('rolls back like count and button state on unlike error and displays error message', async () => {
      mockVideoResponse({ ...sampleVideo, likedByMe: true, likes: 10 });
      mockedDelete.mockRejectedValueOnce(new Error('Server error'));
      renderAs('alice');

      const unlikeButton = await screen.findByRole('button', { name: 'Unlike video' });
      expect(unlikeButton).toHaveTextContent('10 likes');

      await act(async () => {
        fireEvent.click(unlikeButton);
      });

      expect(unlikeButton).toHaveAttribute('aria-pressed', 'true');
      expect(unlikeButton).toHaveAttribute('aria-label', 'Unlike video');
      expect(unlikeButton).toHaveTextContent('10 likes');

      const errorAlert = screen.getByRole('alert');
      expect(errorAlert).toBeInTheDocument();
      expect(errorAlert).toHaveTextContent('Failed to update like');
    });

    it('never displays a negative like count when decrementing at 0 likes', async () => {
      mockVideoResponse({ ...sampleVideo, likedByMe: true, likes: 0 });
      mockedDelete.mockResolvedValueOnce({ data: { videoId: 42, likeCount: 0, likedByMe: false } });
      renderAs('alice');

      const unlikeButton = await screen.findByRole('button', { name: 'Unlike video' });
      expect(unlikeButton).toHaveTextContent('0 likes');

      await act(async () => {
        fireEvent.click(unlikeButton);
      });

      expect(unlikeButton).toHaveTextContent('0 likes');
    });
  });

  describe('Delete video', () => {
    it('does not render Delete button for anonymous user or non-owner', async () => {
      mockVideoResponse();
      renderAs(null);
      await screen.findByRole('heading', { level: 1, name: sampleVideo.title });
      expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();

      // Render as another user
      renderAs('another_user');
      await screen.findByRole('heading', { level: 1, name: sampleVideo.title });
      expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    });

    it('renders Save link when anonymous and Save button dropdown when authenticated', async () => {
      mockVideoResponse();
      const { unmount } = renderAs(null);
      await screen.findByRole('heading', { level: 1, name: sampleVideo.title });
      expect(screen.getByRole('link', { name: 'Save' })).toHaveAttribute('href', '/login');
      unmount();

      mockedGet.mockImplementation((url: string) => {
        if (typeof url === 'string' && url.includes('/comments')) {
          return Promise.resolve({
            data: { content: [], page: 0, size: 10, totalElements: 0, totalPages: 1, last: true },
          });
        }
        if (typeof url === 'string' && url.includes('/related')) {
          return Promise.resolve({ data: [] });
        }
        if (typeof url === 'string' && url.includes('/users/me/playlists')) {
          return Promise.resolve({
            data: [
              {
                id: 1,
                name: 'Watch later',
                watchLater: true,
                videoCount: 0,
                containsVideo: false,
                createdAt: '2026-11-25T10:00:00Z',
              },
            ],
          });
        }
        return Promise.resolve({ data: sampleVideo });
      });

      renderAs('alice');
      const saveBtn = await screen.findByRole('button', { name: 'Save' });
      await act(async () => {
        fireEvent.click(saveBtn);
      });
      expect(await screen.findByLabelText(/Watch later/i)).toBeInTheDocument();
    });

    it('renders Delete button next to Edit for video owner', async () => {
      mockVideoResponse();
      renderAs(sampleVideo.author);

      const deleteBtn = await screen.findByRole('button', { name: 'Delete' });
      const editBtn = screen.getByRole('button', { name: 'Edit' });

      expect(deleteBtn).toBeInTheDocument();
      expect(editBtn).toBeInTheDocument();
    });

    it('opens confirmation modal and dismisses on Cancel', async () => {
      mockVideoResponse();
      renderAs(sampleVideo.author);

      const deleteBtn = await screen.findByRole('button', { name: 'Delete' });
      fireEvent.click(deleteBtn);

      const dialog = screen.getByRole('dialog');
      expect(dialog).toBeInTheDocument();
      expect(screen.getByText(/Are you sure you want to delete this video/i)).toBeInTheDocument();

      const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
      fireEvent.click(cancelBtn);

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(mockedDelete).not.toHaveBeenCalled();
    });

    it('opens confirmation modal and dismisses on Close (X) button', async () => {
      mockVideoResponse();
      renderAs(sampleVideo.author);

      const deleteBtn = await screen.findByRole('button', { name: 'Delete' });
      fireEvent.click(deleteBtn);

      expect(screen.getByRole('dialog')).toBeInTheDocument();

      const closeBtn = screen.getByRole('button', { name: 'Close' });
      fireEvent.click(closeBtn);

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(mockedDelete).not.toHaveBeenCalled();
    });

    it('confirms deletion, calls videoService.deleteVideo, and navigates to owner profile on success', async () => {
      mockVideoResponse();
      mockedDelete.mockResolvedValueOnce({ data: null });
      renderAs(sampleVideo.author);

      const deleteBtn = await screen.findByRole('button', { name: 'Delete' });
      fireEvent.click(deleteBtn);

      const confirmDeleteBtn = screen.getByRole('dialog').querySelector('.modal-footer .btn-danger') as HTMLElement;
      expect(confirmDeleteBtn).toBeInTheDocument();

      await act(async () => {
        fireEvent.click(confirmDeleteBtn);
      });

      expect(mockedDelete).toHaveBeenCalledWith(
        'other/videos/42',
        expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer jwt' }) })
      );

      // On success, navigated to owner's profile
      expect(await screen.findByText('User Profile')).toBeInTheDocument();
    });

    it('shows error alert inside modal when deletion fails', async () => {
      mockVideoResponse();
      mockedDelete.mockRejectedValueOnce(new Error('Network error: failed to delete'));
      renderAs(sampleVideo.author);

      const deleteBtn = await screen.findByRole('button', { name: 'Delete' });
      fireEvent.click(deleteBtn);

      const confirmDeleteBtn = screen.getByRole('dialog').querySelector('.modal-footer .btn-danger') as HTMLElement;

      await act(async () => {
        fireEvent.click(confirmDeleteBtn);
      });

      const errorAlert = screen.getByRole('alert');
      expect(errorAlert).toBeInTheDocument();
      expect(errorAlert).toHaveTextContent('Failed to delete video');
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
  });

  describe('related videos', () => {
    it('renders the related videos sidebar on the video page', async () => {
      mockedGet.mockImplementation((url: string) => {
        if (typeof url === 'string' && url.includes('/comments')) {
          return Promise.resolve({
            data: { content: [], page: 0, size: 10, totalElements: 0, totalPages: 1, last: true },
          });
        }
        if (typeof url === 'string' && url.includes('/related')) {
          return Promise.resolve({
            data: [{ id: 99, title: 'Ocean Life', author: 'marine', duration: 180, views: 450, thumbnail: '99.webp' }],
          });
        }
        return Promise.resolve({ data: sampleVideo });
      });

      renderWithRoute();

      expect(await screen.findByRole('heading', { level: 2, name: 'Related videos' })).toBeInTheDocument();
      const relatedLink = await screen.findByRole('link', { name: 'Ocean Life' });
      expect(relatedLink).toHaveAttribute('href', '/videos/99');
    });
  });

  it('translates known categories and keeps user-defined ones and tags as stored', async () => {
    mockVideoResponse({ ...sampleVideo, categories: ['Music', 'Documentary'], tags: ['music', 'live'] });
    await act(async () => {
      await i18n.changeLanguage('es');
    });

    renderWithRoute();

    expect(await screen.findByText('Música')).toBeInTheDocument();
    expect(screen.getByText('Documentary')).toBeInTheDocument();
    expect(screen.getByText('#music')).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage('en');
    });
    expect(screen.getByText('Music')).toBeInTheDocument();
    expect(screen.queryByText('Música')).not.toBeInTheDocument();
  });

  it('notifies liked-videos subscribers after liking and unliking a video', async () => {
    mockVideoResponse({ ...sampleVideo, likedByMe: false });
    mockedPut.mockResolvedValueOnce({ data: { videoId: 42, likeCount: 351, likedByMe: true } });
    mockedDelete.mockResolvedValueOnce({ data: { videoId: 42, likeCount: 350, likedByMe: false } });

    const listener = jest.fn();
    const unsubscribe = subscribeLikedVideosChanged(listener);

    try {
      renderAs('alice');

      const likeButton = await screen.findByRole('button', { name: 'Like video' });
      await act(async () => {
        fireEvent.click(likeButton);
      });
      expect(listener).toHaveBeenCalledTimes(1);

      const unlikeButton = await screen.findByRole('button', { name: 'Unlike video' });
      await act(async () => {
        fireEvent.click(unlikeButton);
      });
      expect(listener).toHaveBeenCalledTimes(2);
    } finally {
      unsubscribe();
    }
  });
});
