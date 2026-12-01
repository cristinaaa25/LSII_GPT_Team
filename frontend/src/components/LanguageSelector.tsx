import React from 'react';
import { useTranslation } from 'react-i18next';
import { currentLanguage, isSupportedLanguage, setLanguage, SUPPORTED_LANGUAGES } from '../i18n';

/** Header dropdown to switch the UI language (each option is written in its own language). */
const LanguageSelector: React.FC = () => {
  const { t, i18n } = useTranslation();
  // Re-read on every render: useTranslation re-renders this component when the language changes
  const value = isSupportedLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : currentLanguage();

  const handleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value;
    if (isSupportedLanguage(next)) void setLanguage(next);
  };

  return (
    <select
      className="form-select pt-language-select"
      aria-label={t('language.label')}
      title={t('language.label')}
      value={value}
      onChange={handleChange}
    >
      {SUPPORTED_LANGUAGES.map((language) => (
        <option key={language} value={language} lang={language}>
          {t(`language.${language}`)}
        </option>
      ))}
    </select>
  );
};

export default LanguageSelector;
