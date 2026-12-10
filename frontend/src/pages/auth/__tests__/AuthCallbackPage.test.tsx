import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import AuthCallbackPage from '../AuthCallbackPage';
import { useAuth } from '../../../hooks/useAuth';
import { POST_LOGIN_REDIRECT_KEY } from '../../../utils/redirect';

jest.mock('../../../hooks/useAuth');

const mockedUseAuth = useAuth as jest.Mock;

const LoginProbe = () => {
  const { search, state } = useLocation();
  const from = (state as { from?: { pathname?: string } } | null)?.from?.pathname;
  return (
    <div>
      Login Page {search}
      {from ? ` from ${from}` : ''}
    </div>
  );
};

const PageProbe = () => {
  const { pathname, search } = useLocation();
  return <div>Page {`${pathname}${search}`}</div>;
};

describe('AuthCallbackPage', () => {
  const loginWithToken = jest.fn();

  afterEach(() => sessionStorage.clear());

  beforeEach(() => {
    loginWithToken.mockReset();
    mockedUseAuth.mockReturnValue({ loginWithToken });
  });

  const renderAt = (url: string) =>
    render(
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/" element={<div>Home Page Content</div>} />
          <Route path="/login" element={<LoginProbe />} />
          <Route path="/videos/:id" element={<PageProbe />} />
        </Routes>
      </MemoryRouter>
    );

  it('shows a progress message while signing in', () => {
    loginWithToken.mockReturnValue(new Promise(() => {}));

    renderAt('/auth/callback#token=abc.def.ghi');

    expect(screen.getByText(/Signing you in/i)).toBeInTheDocument();
  });

  it('stores the token from the fragment and goes home', async () => {
    loginWithToken.mockResolvedValue({ id: 1, username: 'alice', email: 'alice@gmail.com' });

    renderAt('/auth/callback#token=abc.def.ghi');

    expect(await screen.findByText('Home Page Content')).toBeInTheDocument();
    expect(loginWithToken).toHaveBeenCalledTimes(1);
    expect(loginWithToken).toHaveBeenCalledWith('abc.def.ghi');
  });

  it('goes back to login with an error when the fragment has no token', async () => {
    renderAt('/auth/callback');

    expect(await screen.findByText('Login Page ?error=google')).toBeInTheDocument();
    expect(loginWithToken).not.toHaveBeenCalled();
  });

  it('goes back to login with an error when the token is rejected', async () => {
    loginWithToken.mockRejectedValue(new Error('401'));

    renderAt('/auth/callback#token=expired');

    expect(await screen.findByText('Login Page ?error=google')).toBeInTheDocument();
  });

  it('returns to the remembered page after signing in, only once', async () => {
    loginWithToken.mockResolvedValue({ id: 1, username: 'alice', email: 'alice@gmail.com' });
    sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, '/videos/7?t=30');

    renderAt('/auth/callback#token=abc.def.ghi');

    expect(await screen.findByText('Page /videos/7?t=30')).toBeInTheDocument();
    expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBeNull();
  });

  it.each(['//evil.example/x', '/\\evil.example', 'https://evil.example/x', '/auth/callback#token=x'])(
    'ignores the unsafe remembered target %s and goes home',
    async (target) => {
      loginWithToken.mockResolvedValue({ id: 1, username: 'alice', email: 'alice@gmail.com' });
      sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, target);

      renderAt('/auth/callback#token=abc.def.ghi');

      expect(await screen.findByText('Home Page Content')).toBeInTheDocument();
    }
  );

  it('keeps the remembered page on the login page when Google login fails', async () => {
    loginWithToken.mockRejectedValue(new Error('401'));
    sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, '/videos/7');

    renderAt('/auth/callback#token=expired');

    expect(await screen.findByText('Login Page ?error=google from /videos/7')).toBeInTheDocument();
  });
});
