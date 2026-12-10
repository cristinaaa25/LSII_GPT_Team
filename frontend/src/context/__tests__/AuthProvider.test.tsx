import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { AuthProvider } from '../AuthProvider';
import { useAuth } from '../../hooks/useAuth';
import { authService } from '../../services/authService';

jest.mock('../../services/authService');

const mockedAuthService = authService as jest.Mocked<typeof authService>;

describe('AuthProvider', () => {
  const dummyUser = {
    id: 1,
    username: 'bob',
    email: 'bob@example.com',
    displayName: 'Bob B',
    avatarUrl: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('initializes with no user when no token is stored', async () => {
    mockedAuthService.getToken.mockReturnValue(null);

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it('restores authenticated session when valid token is stored', async () => {
    mockedAuthService.getToken.mockReturnValue('stored-jwt');
    mockedAuthService.getMe.mockResolvedValueOnce(dummyUser);

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.user).toEqual(dummyUser);
    expect(result.current.token).toBe('stored-jwt');
    expect(result.current.isAuthenticated).toBe(true);
  });

  it('clears token and resets user when stored token fails verification', async () => {
    mockedAuthService.getToken.mockReturnValue('invalid-jwt');
    mockedAuthService.getMe.mockRejectedValueOnce(new Error('Unauthorized'));

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(mockedAuthService.removeToken).toHaveBeenCalled();
    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it('handles login flow successfully', async () => {
    mockedAuthService.getToken.mockReturnValue(null);
    mockedAuthService.login.mockResolvedValueOnce({
      token: 'new-token',
      user: dummyUser,
    });

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      const res = await result.current.login({ email: 'bob@example.com', password: 'password123' });
      expect(res.token).toBe('new-token');
    });

    expect(mockedAuthService.setToken).toHaveBeenCalledWith('new-token');
    expect(result.current.token).toBe('new-token');
    expect(result.current.user).toEqual(dummyUser);
    expect(result.current.isAuthenticated).toBe(true);
  });

  it('handles register flow successfully', async () => {
    mockedAuthService.getToken.mockReturnValue(null);
    mockedAuthService.register.mockResolvedValueOnce({
      token: 'reg-token',
      user: dummyUser,
    });

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      const res = await result.current.register({
        username: 'bob',
        email: 'bob@example.com',
        password: 'password123',
      });
      expect(res.token).toBe('reg-token');
    });

    expect(mockedAuthService.setToken).toHaveBeenCalledWith('reg-token');
    expect(result.current.token).toBe('reg-token');
    expect(result.current.user).toEqual(dummyUser);
  });

  it('handles logout flow and removes token even on service rejection', async () => {
    mockedAuthService.getToken.mockReturnValue('active-token');
    mockedAuthService.getMe.mockResolvedValueOnce(dummyUser);
    mockedAuthService.logout.mockRejectedValueOnce(new Error('Network error'));

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });

    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));

    await act(async () => {
      await result.current.logout();
    });

    expect(mockedAuthService.removeToken).toHaveBeenCalled();
    expect(result.current.user).toBeNull();
    expect(result.current.token).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it('updates current user via updateUser callback', async () => {
    mockedAuthService.getToken.mockReturnValue(null);

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      result.current.updateUser(dummyUser);
    });

    expect(result.current.user).toEqual(dummyUser);
  });

  it('signs in with a token from the Google callback after validating it', async () => {
    mockedAuthService.getToken.mockReturnValue(null);
    mockedAuthService.getMe.mockResolvedValueOnce(dummyUser);

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await result.current.loginWithToken('google-jwt');
    });

    expect(mockedAuthService.getMe).toHaveBeenCalledWith('google-jwt');
    expect(mockedAuthService.setToken).toHaveBeenCalledWith('google-jwt');
    expect(result.current.token).toBe('google-jwt');
    expect(result.current.user).toEqual(dummyUser);
    expect(result.current.isAuthenticated).toBe(true);
  });

  it('does not keep a token from the Google callback that the backend rejects', async () => {
    mockedAuthService.getToken.mockReturnValue(null);
    mockedAuthService.getMe.mockRejectedValueOnce(new Error('401'));

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    await act(async () => {
      await expect(result.current.loginWithToken('bad-jwt')).rejects.toThrow('401');
    });

    expect(mockedAuthService.setToken).not.toHaveBeenCalled();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it('does not update state if unmounted while verifying a stored token (resolve or reject)', async () => {
    let resolveUser!: (user: typeof dummyUser) => void;
    mockedAuthService.getToken.mockReturnValue('pending-jwt');
    mockedAuthService.getMe.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUser = resolve;
        })
    );

    const first = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });
    first.unmount();
    await act(async () => {
      resolveUser(dummyUser);
    });

    let rejectUser!: (reason: Error) => void;
    mockedAuthService.getToken.mockReturnValue('pending-bad-jwt');
    mockedAuthService.getMe.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectUser = reject;
        })
    );

    const second = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });
    second.unmount();
    await act(async () => {
      rejectUser(new Error('Expired'));
    });

    expect(mockedAuthService.removeToken).toHaveBeenCalled();
  });
});
