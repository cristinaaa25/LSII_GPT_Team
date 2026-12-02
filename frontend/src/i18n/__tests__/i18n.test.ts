import i18n, {
  currentLanguage,
  DEFAULT_LANGUAGE,
  detectBrowserLanguage,
  isSupportedLanguage,
  LANGUAGE_STORAGE_KEY,
  readStoredLanguage,
  resolveInitialLanguage,
  setLanguage,
  storeLanguage,
} from '..';

describe('i18n setup', () => {
  afterEach(async () => {
    jest.restoreAllMocks();
    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    await i18n.changeLanguage('en');
  });

  it('starts in English in the test environment', () => {
    expect(i18n.language).toBe('en');
    expect(currentLanguage()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(i18n.t('header.upload')).toBe('Upload');
  });

  it('recognises only the supported languages', () => {
    expect(isSupportedLanguage('en')).toBe(true);
    expect(isSupportedLanguage('es')).toBe(true);
    expect(isSupportedLanguage('ca')).toBe(true);
    expect(isSupportedLanguage('fr')).toBe(false);
    expect(isSupportedLanguage(null)).toBe(false);
  });

  describe('browser language detection', () => {
    it('uses the first supported browser language, ignoring the region', () => {
      expect(detectBrowserLanguage(['ca-ES', 'es-ES', 'en'])).toBe('ca');
      expect(detectBrowserLanguage(['fr-FR', 'es-MX'])).toBe('es');
      expect(detectBrowserLanguage(['EN-gb'])).toBe('en');
    });

    it('returns null when no browser language is supported', () => {
      expect(detectBrowserLanguage(['fr-FR', 'de'])).toBeNull();
      expect(detectBrowserLanguage([])).toBeNull();
    });

    it('reads navigator.languages by default', () => {
      jest.spyOn(navigator, 'languages', 'get').mockReturnValue(['es-ES', 'en']);
      expect(detectBrowserLanguage()).toBe('es');
    });

    it('falls back to navigator.language when navigator.languages is empty', () => {
      jest.spyOn(navigator, 'languages', 'get').mockReturnValue([]);
      jest.spyOn(navigator, 'language', 'get').mockReturnValue('ca');
      expect(detectBrowserLanguage()).toBe('ca');
    });
  });

  describe('initial language (first visit vs saved choice)', () => {
    it('uses the browser language on the first visit', () => {
      jest.spyOn(navigator, 'languages', 'get').mockReturnValue(['ca-ES']);
      expect(resolveInitialLanguage()).toBe('ca');
    });

    it('falls back to English when the browser language is not supported', () => {
      jest.spyOn(navigator, 'languages', 'get').mockReturnValue(['ja-JP', 'fr']);
      expect(resolveInitialLanguage()).toBe(DEFAULT_LANGUAGE);
    });

    it('prefers the saved choice over the browser language', () => {
      jest.spyOn(navigator, 'languages', 'get').mockReturnValue(['ca-ES']);
      localStorage.setItem(LANGUAGE_STORAGE_KEY, 'es');
      expect(resolveInitialLanguage()).toBe('es');
    });

    it('ignores an unsupported saved value', () => {
      jest.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
      localStorage.setItem(LANGUAGE_STORAGE_KEY, 'klingon');
      expect(readStoredLanguage()).toBeNull();
      expect(resolveInitialLanguage()).toBe('en');
    });
  });

  describe('persistence', () => {
    it('saves the choice, switches the texts and updates <html lang>', async () => {
      await setLanguage('es');
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('es');
      expect(i18n.t('header.upload')).toBe('Subir');
      expect(document.documentElement.lang).toBe('es');

      await setLanguage('ca');
      expect(readStoredLanguage()).toBe('ca');
      expect(i18n.t('header.upload')).toBe('Puja');
      expect(document.documentElement.lang).toBe('ca');
    });

    it('keeps working when localStorage is blocked', async () => {
      jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('SecurityError');
      });
      jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });

      expect(readStoredLanguage()).toBeNull();
      expect(() => storeLanguage('es')).not.toThrow();
      await setLanguage('es');
      expect(i18n.t('header.upload')).toBe('Subir');
    });
  });

  it('falls back to English for keys missing in another language', async () => {
    i18n.addResource('en', 'translation', 'test.onlyEnglish', 'Only in English');
    await i18n.changeLanguage('ca');
    expect(i18n.t('test.onlyEnglish')).toBe('Only in English');
  });
});
