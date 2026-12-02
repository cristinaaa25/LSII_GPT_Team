// Jest setup (see jest.config.ts): loads the translations and runs every test in English, so tests keep asserting
// the English texts. Lives under src/ so it is type-checked with the app (DOM lib), unlike jest.setup.ts.
import i18n, { LANGUAGE_STORAGE_KEY } from '.';

beforeEach(async () => {
  try {
    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
  } catch {
    // ignore
  }
  if (i18n.language !== 'en') await i18n.changeLanguage('en');
});
