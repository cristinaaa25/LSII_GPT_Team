import i18n from '..';
import {
  getErrorDetail,
  getErrorStatus,
  getRetryAfterSeconds,
  translateError,
  translateKnownDetail,
  TRANSLATED_STATUSES,
} from '../errors';

const apiError = (status: number, detail?: unknown) => ({
  response: { status, data: detail === undefined ? {} : detail },
});

describe('translateError', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en');
  });

  it('reads the status and the ProblemDetail/message/plain-text detail', () => {
    expect(getErrorStatus(apiError(409))).toBe(409);
    expect(getErrorStatus(new Error('x'))).toBeUndefined();
    expect(getErrorStatus(null)).toBeUndefined();
    expect(getErrorDetail(apiError(400, { detail: 'Title is required' }))).toBe('Title is required');
    expect(getErrorDetail(apiError(400, { message: 'From message' }))).toBe('From message');
    expect(getErrorDetail(apiError(400, 'Plain body'))).toBe('Plain body');
    expect(getErrorDetail(apiError(400, { detail: '  ' }))).toBeUndefined();
    expect(getErrorDetail('boom')).toBeUndefined();
  });

  it.each([
    [409, 'Email already in use', 'This email is already registered.'],
    [409, 'Username already in use', 'This username is already taken.'],
    [400, 'Invalid email format', 'The email address is not valid.'],
    [400, 'Title must not exceed 255 characters', 'The title cannot exceed 255 characters.'],
    [400, 'Only video/mp4 files are supported', 'Only MP4 videos are supported.'],
    [400, 'Thumbnail must be a PNG, JPG or WEBP image', 'The image must be PNG, JPG or WEBP.'],
    [400, 'Avatar size must not exceed 2MB', 'The image is larger than 2 MB.'],
    [413, 'File size exceeds the 100MB limit', 'The file is larger than 100 MB.'],
    [400, 'Comment must not exceed 2000 characters', 'The comment cannot exceed 2000 characters.'],
    [409, 'A playlist named "Road trip" already exists', 'You already have a playlist with this name.'],
    [400, '"Liked videos" is a reserved playlist name', '"Liked videos" is a reserved name.'],
    [401, 'Invalid credentials', 'Invalid email/username or password.'],
  ])('maps the known %s "%s" to a field-specific text', (status, detail, expected) => {
    expect(translateError(apiError(status, { detail }), 'upload.failed')).toBe(expected);
  });

  it('translates every field of a joined validation message, in order', () => {
    const detail = 'Username must be between 3 and 50 characters, Password must be at least 8 characters';
    expect(translateError(apiError(400, { detail }), 'register.failed')).toBe(
      'The username must be between 3 and 50 characters. The password must be at least 8 characters.'
    );
  });

  it.each(TRANSLATED_STATUSES)('falls back to the generic text for an unknown %s detail', (status) => {
    expect(translateError(apiError(status, { detail: 'Something new' }), 'upload.failed')).toBe(
      i18n.t(`errors.http.${status}`)
    );
  });

  it('uses the screen-specific text for a status when given', () => {
    expect(
      translateError(apiError(403, { detail: 'Forbidden' }), 'videoEdit.failed', {
        byStatus: { 403: 'videoEdit.forbidden' },
      })
    ).toBe('You can only edit your own videos.');
  });

  it('uses the fallback for network errors, 5xx and non-Error values without showing their message', () => {
    expect(translateError(new Error('Network Error'), 'upload.failed')).toBe('Failed to upload video');
    expect(translateError(apiError(500, { detail: 'NullPointerException' }), 'upload.failed')).toBe(
      'Failed to upload video'
    );
    expect(translateError('boom', 'upload.failed')).toBe('Failed to upload video');
  });

  it('returns the texts in the current language', async () => {
    await i18n.changeLanguage('es');
    expect(translateError(apiError(409, { detail: 'Username already in use' }), 'register.failed')).toBe(
      'Este nombre de usuario ya está en uso.'
    );
    expect(translateError(apiError(429), 'register.failed')).toBe(
      'Demasiadas solicitudes. Espera un momento y vuelve a intentarlo.'
    );
    await i18n.changeLanguage('ca');
    expect(translateError(apiError(413, { detail: 'File size exceeds the 100MB limit' }), 'upload.failed')).toBe(
      'El fitxer supera els 100 MB.'
    );
  });

  it('returns null for details it does not know', () => {
    expect(translateKnownDetail(undefined)).toBeNull();
    expect(translateKnownDetail('Unexpected')).toBeNull();
  });

  it('reads Retry-After seconds from plain headers or AxiosHeaders-like objects', () => {
    expect(getRetryAfterSeconds({ response: { headers: { 'retry-after': '120' } } })).toBe(120);
    expect(getRetryAfterSeconds({ response: { headers: { 'Retry-After': '45' } } })).toBe(45);
    expect(
      getRetryAfterSeconds({ response: { headers: { get: (k: string) => (k === 'retry-after' ? '900' : null) } } })
    ).toBe(900);
    expect(getRetryAfterSeconds({ response: { headers: { 'retry-after': '0' } } })).toBeUndefined();
    expect(getRetryAfterSeconds({ response: { headers: { 'retry-after': 'abc' } } })).toBeUndefined();
    expect(getRetryAfterSeconds(new Error('nope'))).toBeUndefined();
  });
});
