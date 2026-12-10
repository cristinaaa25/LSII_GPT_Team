import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { currentLanguage, isSupportedLanguage, setLanguage, SUPPORTED_LANGUAGES, type Language } from '../../i18n';
import Icon from '../ui/Icon';

/**
 * Header menu to switch the UI language: a compact pill (globe + current code) that opens a small menu where each
 * language is written in its own language. Menu-button pattern: arrow keys, Home/End, Escape and outside click.
 */
const LanguageSelector: React.FC = () => {
  const { t, i18n } = useTranslation();
  // Re-read on every render: useTranslation re-renders this component when the language changes
  const value = isSupportedLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : currentLanguage();
  const [open, setOpen] = useState(false);
  // Index of the item to focus when the menu opens (current language, or first/last for arrow keys)
  const [focusIndex, setFocusIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  const openMenu = (index: number) => {
    setFocusIndex(index);
    setOpen(true);
  };

  const closeMenu = (returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  };

  // Move focus into the menu when it opens or the active item changes
  useEffect(() => {
    if (open) itemRefs.current[focusIndex]?.focus();
  }, [open, focusIndex]);

  // Close on a click outside (focus stays where the user clicked)
  useEffect(() => {
    if (!open) return undefined;
    const onMouseDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [open]);

  const currentIndex = Math.max(0, SUPPORTED_LANGUAGES.indexOf(value));
  const last = SUPPORTED_LANGUAGES.length - 1;

  const choose = (language: Language) => {
    closeMenu(true);
    if (language !== value) void setLanguage(language);
  };

  const onTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openMenu(event.key === 'ArrowDown' ? currentIndex : last);
    }
  };

  const onMenuKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    const keys: Record<string, () => void> = {
      ArrowDown: () => setFocusIndex((i) => (i + 1) % SUPPORTED_LANGUAGES.length),
      ArrowUp: () => setFocusIndex((i) => (i - 1 + SUPPORTED_LANGUAGES.length) % SUPPORTED_LANGUAGES.length),
      Home: () => setFocusIndex(0),
      End: () => setFocusIndex(last),
      Escape: () => closeMenu(true),
      Tab: () => closeMenu(false),
    };
    const action = keys[event.key];
    if (!action) return;
    if (event.key !== 'Tab') event.preventDefault();
    action();
  };

  return (
    <div className="pt-language" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="btn pt-header-btn pt-language-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t('language.label')}
        title={t('language.label')}
        onClick={() => (open ? closeMenu(false) : openMenu(currentIndex))}
        onKeyDown={onTriggerKeyDown}
      >
        <Icon name="globe" size={18} />
        <span className="pt-language-code">{value.toUpperCase()}</span>
        <Icon name="chevron-down" size={14} className="pt-language-chevron" />
      </button>

      {open && (
        <ul
          id={menuId}
          role="menu"
          aria-label={t('language.label')}
          className="dropdown-menu show pt-language-menu shadow"
          onKeyDown={onMenuKeyDown}
        >
          {SUPPORTED_LANGUAGES.map((language, index) => {
            const selected = language === value;
            return (
              <li key={language} role="none">
                <button
                  ref={(element) => {
                    itemRefs.current[index] = element;
                  }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={selected}
                  lang={language}
                  tabIndex={index === focusIndex ? 0 : -1}
                  className={`dropdown-item pt-language-item ${selected ? 'is-selected' : ''}`}
                  onClick={() => choose(language)}
                >
                  <span className="pt-language-name">{t(`language.${language}`)}</span>
                  <span className="pt-language-item-code" aria-hidden="true">
                    {language.toUpperCase()}
                  </span>
                  <span className="pt-language-check" aria-hidden="true">
                    {selected && <Icon name="check" size={16} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default LanguageSelector;
