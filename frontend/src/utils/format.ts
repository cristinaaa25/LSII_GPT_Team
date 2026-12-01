import i18n, { currentLanguage, type Language } from '../i18n';
import { getEnv } from './Env';

/** BCP 47 locale used by Intl for each UI language. */
const INTL_LOCALES: Record<Language, string> = { en: 'en-US', es: 'es-ES', ca: 'ca-ES' };

/** Intl locale for the current UI language. */
export const intlLocale = (): string => INTL_LOCALES[currentLanguage()];

/** Formats a number with the separators of the current language, e.g. 12345 -> "12,345" / "12.345". */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat(intlLocale()).format(value);
}

/** Formats seconds as m:ss or h:mm:ss. */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Formats a view count compactly in the current language, e.g. 1234 -> "1.2K views" / "1,2 mil visualizaciones". */
export function formatViews(views: number): string {
  const value = new Intl.NumberFormat(intlLocale(), { notation: 'compact', maximumFractionDigits: 1 }).format(views);
  return i18n.t('format.views', { count: views, value });
}

/** Formats an ISO date string as a medium date in the current language, e.g. "May 15, 2024" / "15 may 2024". */
export function formatDate(dateString: string | null | undefined): string {
  if (!dateString) return '';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(intlLocale(), {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/** Resolves an avatar or media URL against MEDIA_BASE_URL. */
export function resolveAvatarUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const path = trimmed.replace(/^\/?media\//, '').replace(/^\//, '');
  return `${getEnv().MEDIA_BASE_URL}/${path}`;
}

/** Formats an ISO date (YYYY-MM-DD) for chart axis ticks as a short day and month, e.g. "Nov 4" / "4 nov". */
export function formatChartDate(val: string | null | undefined): string {
  if (typeof val !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(val)) return val ?? '';
  // Parsed and formatted in UTC so the day does not shift with the viewer's time zone
  const date = new Date(`${val.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return val;
  return date.toLocaleDateString(intlLocale(), { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** "1 subscriber", "0 subscribers", "12,345 subscribers" in the current language. */
export function formatSubscribers(count: number): string {
  return i18n.t('format.subscribers', { count, value: formatNumber(count) });
}

const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

/** Formats an ISO timestamp as a relative age in the current language: "just now", "5 minutes ago", "hace 2 horas". */
export function formatTimeAgo(dateString: string | null | undefined, nowMs = Date.now()): string {
  if (!dateString) return '';
  const timestamp = Date.parse(dateString);
  if (Number.isNaN(timestamp)) return '';
  const diffSeconds = Math.max(0, Math.floor((nowMs - timestamp) / 1000));
  if (diffSeconds < 60) return i18n.t('format.justNow');
  const formatter = new Intl.RelativeTimeFormat(intlLocale(), { numeric: 'always' });
  for (const [unit, seconds] of RELATIVE_UNITS) {
    // Largest unit first: years from 365 days, months from 30 days
    const amount = Math.floor(diffSeconds / seconds);
    if (amount >= 1) return formatter.format(-amount, unit);
  }
  return i18n.t('format.justNow');
}
