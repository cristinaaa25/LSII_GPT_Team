import {
  consumePostLoginRedirect,
  POST_LOGIN_REDIRECT_KEY,
  redirectFromState,
  rememberPostLoginRedirect,
  safeRedirectPath,
} from '../redirect';

describe('redirect', () => {
  afterEach(() => sessionStorage.clear());

  it('accepts same-origin relative paths with query and hash', () => {
    expect(safeRedirectPath('/')).toBe('/');
    expect(safeRedirectPath('/videos/7?t=30#c')).toBe('/videos/7?t=30#c');
    expect(safeRedirectPath('/search?q=a%20b')).toBe('/search?q=a%20b');
  });

  it.each([
    null,
    undefined,
    42,
    '',
    'videos/7',
    'https://evil.example/',
    '//evil.example/x',
    '/\\evil.example',
    '/\tevil',
    'javascript:alert(1)',
    '/login',
    '/register?x=1',
    '/auth/callback#token=abc',
  ])('rejects %p', (value) => {
    expect(safeRedirectPath(value)).toBeNull();
  });

  it('reads the target from a router state.from location', () => {
    expect(redirectFromState({ from: { pathname: '/history', search: '?page=2', hash: '' } })).toBe('/history?page=2');
    expect(redirectFromState({ from: { pathname: '/history' } })).toBe('/history');
    expect(redirectFromState({ from: { pathname: '//evil.example' } })).toBeNull();
    expect(redirectFromState({ from: {} })).toBeNull();
    expect(redirectFromState(null)).toBeNull();
    expect(redirectFromState(undefined)).toBeNull();
  });

  it('remembers a safe target once and validates it again when reading', () => {
    rememberPostLoginRedirect('/playlists');
    expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBe('/playlists');
    expect(consumePostLoginRedirect()).toBe('/playlists');
    expect(consumePostLoginRedirect()).toBeNull();

    rememberPostLoginRedirect('/playlists');
    rememberPostLoginRedirect(null);
    expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBeNull();

    sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, '//evil.example');
    expect(consumePostLoginRedirect()).toBeNull();
    expect(sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY)).toBeNull();
  });

  it('survives disabled storage', () => {
    const spy = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const setSpy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    try {
      expect(() => rememberPostLoginRedirect('/x')).not.toThrow();
      expect(consumePostLoginRedirect()).toBeNull();
    } finally {
      spy.mockRestore();
      setSpy.mockRestore();
    }
  });
});
