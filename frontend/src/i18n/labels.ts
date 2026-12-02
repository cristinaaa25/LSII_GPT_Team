import i18n from './index';
import en from '../locales/en.json';

/**
 * Categories come from the video store (YouTube categories saved by tooling/videoGrabber), from the upload form's
 * list, or are typed by users in the edit form. Only known ones have a translation (`categories.<slug>`); the rest
 * are shown as stored. Translation is for display only: API calls, URLs and forms keep the stored value.
 */
const KNOWN_CATEGORY_SLUGS: ReadonlySet<string> = new Set(Object.keys(en.categories));

/**
 * Safe key part for a stored label: "Science & Technology" -> "science-technology", "Música" -> "musica".
 * Only [a-z0-9-] remain, so i18next separators ("." and ":") in user text can never change the lookup.
 */
export function labelSlug(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Translation key for a known category, or null for user-defined ones. */
export function categoryKey(name: unknown): string | null {
  const slug = labelSlug(name);
  // A Set lookup (not i18n.exists) so names like "constructor" never hit inherited object properties
  return slug && KNOWN_CATEGORY_SLUGS.has(slug) ? `categories.${slug}` : null;
}

/**
 * Display label of a category in the current language; unknown categories are returned unchanged.
 * Call it while rendering in a component that uses `useTranslation()`, so labels follow language changes.
 */
export function translateCategory(name: string): string {
  const key = categoryKey(name);
  return key ? i18n.t(key) : name;
}
