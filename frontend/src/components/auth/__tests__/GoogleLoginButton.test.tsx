import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import GoogleLoginButton from '../GoogleLoginButton';
import { POST_LOGIN_REDIRECT_KEY } from '../../../utils/redirect';

const renderAt = (state?: unknown) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state }]}>
      <GoogleLoginButton />
    </MemoryRouter>
  );

// jsdom does not navigate on link clicks: the click handler runs and the href is what the browser would open
const link = () => screen.getByRole('link', { name: /Continue with Google/i });

describe('GoogleLoginButton', () => {
  afterEach(() => sessionStorage.clear());

  it('links to the backend Google authorization endpoint', () => {
    renderAt();

    // API_DOMAIN comes from the global Env mock in jest.setup.ts
    expect(link()).toHaveAttribute('href', 'http://api.test/oauth2/authorization/google');
  });

  it('remembers the page the user came from before leaving for Google', () => {
    renderAt({ from: { pathname: '/videos/7', search: '?t=30', hash: '' } });

    fireEvent.click(link());

    expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBe('/videos/7?t=30');
  });

  it('clears an old target when there is no page to return to, and ignores unsafe ones', () => {
    sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, '/old');
    renderAt();
    fireEvent.click(link());
    expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBeNull();
  });

  it('does not remember a protocol-relative target', () => {
    renderAt({ from: { pathname: '//evil.example/path' } });
    fireEvent.click(link());
    expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBeNull();
  });
});
