/**
 * Where to go after logging in. Pages send users to /login with `state.from` (the location they were on); Google
 * login leaves the SPA, so the target is kept in sessionStorage until /auth/callback. Only same-origin relative
 * paths are accepted, so a crafted value can never redirect to another site (open redirect).
 */
export const POST_LOGIN_REDIRECT_KEY = 'protube.postLoginRedirect';

// Pages that make no sense to return to after logging in (they would loop or log in again)
const AUTH_PATHS = ['/login', '/register', '/auth/callback'];

interface LocationLike {
  pathname?: unknown;
  search?: unknown;
  hash?: unknown;
}

const hasControlCharacter = (value: string): boolean =>
  [...value].some((char) => char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f);

/** The path if it is a safe same-origin relative path to return to, otherwise null. */
export function safeRedirectPath(value: unknown): string | null {
  if (typeof value !== 'string' || !value.startsWith('/')) return null;
  // "//host" and "/\host" are protocol-relative URLs in browsers; control characters can hide either
  if (value.startsWith('//') || value.startsWith('/\\') || hasControlCharacter(value)) return null;
  const origin = window.location.origin;
  let url: URL;
  try {
    url = new URL(value, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  if (AUTH_PATHS.some((path) => url.pathname === path || url.pathname.startsWith(`${path}/`))) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Target path from a router `state.from` location (set by ProtectedRoute and the "log in" links). */
export function redirectFromState(state: unknown): string | null {
  const from = (state as { from?: LocationLike } | null)?.from;
  if (!from || typeof from.pathname !== 'string') return null;
  const search = typeof from.search === 'string' ? from.search : '';
  const hash = typeof from.hash === 'string' ? from.hash : '';
  return safeRedirectPath(`${from.pathname}${search}${hash}`);
}

/** Remembers where to go after a login that leaves the SPA (Google); clears any old value when there is none. */
export function rememberPostLoginRedirect(path: string | null): void {
  try {
    const safe = safeRedirectPath(path);
    if (safe) sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, safe);
    else sessionStorage.removeItem(POST_LOGIN_REDIRECT_KEY);
  } catch {
    // Storage disabled: the user just lands on the home page
  }
}

/** Reads and forgets the remembered target, validated again (sessionStorage can be edited by the user). */
export function consumePostLoginRedirect(): string | null {
  try {
    const value = sessionStorage.getItem(POST_LOGIN_REDIRECT_KEY);
    sessionStorage.removeItem(POST_LOGIN_REDIRECT_KEY);
    return safeRedirectPath(value);
  } catch {
    return null;
  }
}
