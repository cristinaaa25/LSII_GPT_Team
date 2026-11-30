import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ca from '../locales/ca.json';
import en from '../locales/en.json';
import es from '../locales/es.json';

/** Languages the UI is translated into; English is the default and the fallback for missing keys. */
export const SUPPORTED_LANGUAGES = ['en', 'es', 'ca'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'en';

/** localStorage key holding the language the user picked in the header. */
export const LANGUAGE_STORAGE_KEY = 'protube.language';

/**
 * Browser globals used here, typed structurally: jest.setup.ts imports this module and is type-checked without the
 * DOM lib, and globalThis keeps it safe outside a browser.
 */
interface BrowserGlobals {
  localStorage?: { getItem(key: string): string | null; setItem(key: string, value: string): void };
  document?: { documentElement: { lang: string } };
  navigator?: { languages?: readonly string[]; language?: string };
}
const browser = globalThis as unknown as BrowserGlobals;

export const isSupportedLanguage = (value: unknown): value is Language =>
  typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);

/** The saved choice, or null when there is none or storage is unavailable (private mode, blocked cookies). */
export function readStoredLanguage(): Language | null {
  try {
    const stored = browser.localStorage?.getItem(LANGUAGE_STORAGE_KEY) ?? null;
    return isSupportedLanguage(stored) ? stored : null;
  } catch {
    return null;
  }
}

export function storeLanguage(language: Language): void {
  try {
    browser.localStorage?.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Storage can be blocked: the choice then only lasts for this page load
  }
}

/** First supported language in the browser preferences ("es-ES" -> "es"), or null. */
export function detectBrowserLanguage(
  preferred: readonly string[] = browser.navigator?.languages?.length
    ? browser.navigator.languages
    : [browser.navigator?.language ?? '']
): Language | null {
  for (const tag of preferred) {
    const base = tag?.toLowerCase().split('-')[0];
    if (isSupportedLanguage(base)) return base;
  }
  return null;
}

/** Saved choice first, then the browser language if supported, else English. */
export const resolveInitialLanguage = (): Language =>
  readStoredLanguage() ?? detectBrowserLanguage() ?? DEFAULT_LANGUAGE;

/** The active UI language, always one of SUPPORTED_LANGUAGES. */
export const currentLanguage = (): Language =>
  isSupportedLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : DEFAULT_LANGUAGE;

/** Switches the UI language and remembers the choice. */
export async function setLanguage(language: Language): Promise<void> {
  storeLanguage(language);
  await i18n.changeLanguage(language);
}

const syncDocumentLanguage = (language: string) => {
  if (browser.document) {
    browser.document.documentElement.lang = isSupportedLanguage(language) ? language : DEFAULT_LANGUAGE;
  }
};

i18n.on('languageChanged', syncDocumentLanguage);

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, es: { translation: es }, ca: { translation: ca } },
  lng: resolveInitialLanguage(),
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: [...SUPPORTED_LANGUAGES],
  interpolation: { escapeValue: false }, // React already escapes
  returnNull: false,
  initAsync: false,
  showSupportNotice: false,
});

syncDocumentLanguage(i18n.language);

export default i18n;
