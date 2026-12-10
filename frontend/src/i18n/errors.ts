import i18n from './index';

/**
 * The backend answers in English (ProblemDetail `detail`). The UI never shows those texts directly:
 * known messages are mapped to translated, field-specific texts, and the rest to a translated text per status.
 */

/** HTTP statuses with a generic translated text (`errors.http.<status>`). */
export const TRANSLATED_STATUSES = [400, 401, 403, 404, 409, 413, 429] as const;

interface KnownDetail {
  pattern: RegExp;
  key: string;
  /** Interpolation values taken from the match, e.g. the maximum length. */
  params?: (match: RegExpMatchArray) => Record<string, string | number>;
}

const max = (match: RegExpMatchArray) => ({ max: Number(match[1]) });

/**
 * Backend validation messages users can fix (register, login, upload, edit, comments, playlists, profile).
 * The validation handler joins several messages with ", ", so every pattern is searched in the whole detail.
 */
const KNOWN_DETAILS: KnownDetail[] = [
  { pattern: /Email already in use/i, key: 'errors.field.emailTaken' },
  { pattern: /Username already in use/i, key: 'errors.field.usernameTaken' },
  { pattern: /Username must (?:be at least 3|be between 3 and 50|not exceed 50)/i, key: 'errors.field.usernameLength' },
  { pattern: /Username is required/i, key: 'errors.field.usernameRequired' },
  { pattern: /Invalid email format/i, key: 'errors.field.emailInvalid' },
  { pattern: /Email is required/i, key: 'errors.field.emailRequired' },
  { pattern: /Password must be at least (\d+)/i, key: 'errors.field.passwordTooShort', params: max },
  { pattern: /Password is required/i, key: 'errors.field.passwordRequired' },
  { pattern: /Invalid credentials/i, key: 'errors.field.invalidCredentials' },
  { pattern: /Video file is required/i, key: 'errors.field.videoRequired' },
  { pattern: /Only video\/mp4 files are supported/i, key: 'errors.field.videoTypeInvalid' },
  { pattern: /File size exceeds the (\d+)\s?MB/i, key: 'errors.field.fileTooLarge', params: max },
  { pattern: /Thumbnail must be a PNG, JPG or WEBP/i, key: 'errors.field.imageTypeInvalid' },
  { pattern: /Invalid image format/i, key: 'errors.field.imageTypeInvalid' },
  { pattern: /not a valid PNG, JPG or WEBP image/i, key: 'errors.field.imageTypeInvalid' },
  { pattern: /Avatar size must not exceed (\d+)\s?MB/i, key: 'errors.field.imageTooLarge', params: max },
  { pattern: /Title is required/i, key: 'errors.field.titleRequired' },
  { pattern: /Title must not exceed (\d+)/i, key: 'errors.field.titleTooLong', params: max },
  { pattern: /Description is required/i, key: 'errors.field.descriptionRequired' },
  { pattern: /Description (?:must not|cannot) exceed (\d+)/i, key: 'errors.field.descriptionTooLong', params: max },
  { pattern: /at most (\d+) tags/i, key: 'errors.field.tooManyTags', params: max },
  { pattern: /tags must not exceed (\d+)/i, key: 'errors.field.tagTooLong', params: max },
  { pattern: /Tags must not be blank/i, key: 'errors.field.tagBlank' },
  { pattern: /Categories must not be blank/i, key: 'errors.field.categoryBlank' },
  { pattern: /at most (\d+) categories/i, key: 'errors.field.tooManyCategories', params: max },
  { pattern: /categories must not exceed (\d+)/i, key: 'errors.field.categoryTooLong', params: max },
  { pattern: /Display name cannot exceed (\d+)/i, key: 'errors.field.displayNameTooLong', params: max },
  { pattern: /Comment text (?:is required|must not be empty)/i, key: 'errors.field.commentEmpty' },
  { pattern: /Comment must not exceed (\d+)/i, key: 'errors.field.commentTooLong', params: max },
  { pattern: /A playlist named .* already exists/i, key: 'errors.field.playlistNameTaken' },
  { pattern: /Playlist name is required/i, key: 'errors.field.playlistNameRequired' },
  { pattern: /Playlist name must be at most (\d+)/i, key: 'errors.field.playlistNameTooLong', params: max },
  { pattern: /"Watch later" is a reserved playlist name/i, key: 'errors.field.playlistNameReserved' },
  { pattern: /"Liked videos" is a reserved playlist name/i, key: 'errors.field.likedPlaylistNameReserved' },
];

interface HeadersLike {
  get?: (name: string) => unknown;
  [key: string]: unknown;
}

interface ErrorLike {
  response?: { status?: number; data?: unknown; headers?: HeadersLike };
}

export function getErrorStatus(error: unknown): number | undefined {
  const status = (error as ErrorLike | null)?.response?.status;
  return typeof status === 'number' ? status : undefined;
}

/** Reads the HTTP Retry-After header as positive integer seconds when present. */
export function getRetryAfterSeconds(error: unknown): number | undefined {
  const headers = (error as ErrorLike | null)?.response?.headers;
  if (!headers || typeof headers !== 'object') return undefined;

  let raw: unknown;
  if (typeof headers.get === 'function') {
    raw = headers.get('retry-after');
  }
  if (raw == null) {
    const entry = Object.entries(headers).find(([key]) => key.toLowerCase() === 'retry-after');
    raw = entry?.[1];
  }

  if (typeof raw !== 'string' && typeof raw !== 'number') return undefined;
  const parsed = Number.parseInt(String(raw).trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

/** The backend's English message: ProblemDetail `detail`, or `message`/`error`, or a plain string body. */
export function getErrorDetail(error: unknown): string | undefined {
  const data = (error as ErrorLike | null)?.response?.data;
  if (typeof data === 'string') return data || undefined;
  if (data && typeof data === 'object') {
    for (const field of ['detail', 'message', 'error'] as const) {
      const value = (data as Record<string, unknown>)[field];
      if (typeof value === 'string' && value.trim()) return value;
    }
  }
  return undefined;
}

/** Translated texts for every known message found in the backend detail, in the order they appear. */
export function translateKnownDetail(detail: string | undefined): string | null {
  if (!detail) return null;
  const found = KNOWN_DETAILS.map((known) => ({ known, match: detail.match(known.pattern) }))
    .filter((entry): entry is { known: KnownDetail; match: RegExpMatchArray } => entry.match !== null)
    .sort((a, b) => (a.match.index ?? 0) - (b.match.index ?? 0));
  if (found.length === 0) return null;
  const texts = found.map(({ known, match }) => i18n.t(known.key, known.params?.(match) ?? {}));
  return [...new Set(texts)].join(' ');
}

export interface TranslateErrorOptions {
  /** Screen-specific keys that replace the generic `errors.http.<status>` text, e.g. { 404: 'video.notFound' }. */
  byStatus?: Partial<Record<number, string>>;
}

/**
 * Text to show for a failed request:
 * 1. known backend validation messages -> field-specific translated text (so users know which field is wrong);
 * 2. a screen-specific key for the status, if given;
 * 3. the generic translated text for 400/401/403/404/409/413/429;
 * 4. otherwise the screen's fallback (network errors, 5xx).
 */
export function translateError(error: unknown, fallbackKey: string, options: TranslateErrorOptions = {}): string {
  const status = getErrorStatus(error);
  // Known validation texts only come from the backend; 5xx details are never shown
  if (status === undefined || (status >= 400 && status < 500)) {
    const known = translateKnownDetail(getErrorDetail(error));
    if (known) return known;
  }
  if (status !== undefined) {
    const specific = options.byStatus?.[status];
    if (specific) return i18n.t(specific);
    if ((TRANSLATED_STATUSES as readonly number[]).includes(status)) return i18n.t(`errors.http.${status}`);
  }
  return i18n.t(fallbackKey);
}
