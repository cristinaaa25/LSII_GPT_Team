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

/**
 * Suffix for thousands of millions in languages whose CLDR data has no compact pattern between 10^9 and 10^10:
 * there Intl prints 9,139,800,000 as "9139,8 M". The suffixes are the ones CLDR itself uses from 10^10 on.
 */
const THOUSAND_MILLION_SUFFIX: Partial<Record<Language, string>> = { es: 'mil M', ca: 'kM' };
const THOUSAND_MILLION = 1e9;
// Values that round up to the next unit with one decimal (999,950,000 -> "1 mil M", not "1000 M")
const ROUNDING_EDGE = 0.99995;

/** Compact number in the current language, e.g. 1234 -> "1.2K" / "1,2 mil", 9.1e9 -> "9.1B" / "9,1 mil M". */
export function formatCompact(value: number): string {
  const suffix = THOUSAND_MILLION_SUFFIX[currentLanguage()];
  const abs = Math.abs(value);
  if (suffix && abs >= THOUSAND_MILLION * ROUNDING_EDGE && abs < THOUSAND_MILLION * 1000 * ROUNDING_EDGE) {
    const amount = new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 1 }).format(value / THOUSAND_MILLION);
    // Same no-break space Intl puts between the number and the unit
    return `${amount}\u00a0${suffix}`;
  }
  return new Intl.NumberFormat(intlLocale(), { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

/** Formats a view count compactly in the current language, e.g. 1234 -> "1.2K views" / "1,2 mil visualizaciones". */
export function formatViews(views: number): string {
  return i18n.t('format.views', { count: views, value: formatCompact(views) });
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
