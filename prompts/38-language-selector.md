# Language selector menu

**Approved on:** 2026-12-02 (PR #50)
**Approved by:** team review in PR #50 (approved by cristinaaa25)
**Used for:** replacing a native `<select>` in the header with an accessible, themed menu button (menu-button
pattern with `menuitemradio` items) and its Jest tests.

## Prompt

```
Replace the native <select> language selector in <Header> (also shown in the mobile hamburger menu) with a custom
compact dropdown that matches the header look (theme.css tokens, light and dark mode):
- Trigger: small pill button with the Icon component (globe; add it if missing) + the current language code
  (EN/ES/CA) and a subtle chevron; same height/radius/hover as the other header buttons.
- Menu: popover aligned to the trigger; each option shows the language name in its own language (language.* keys)
  and its code; the current one is marked with a check. Closes on select, outside click and Escape.
- Accessibility: aria-haspopup="menu", aria-expanded and the language.label name on the button; items
  role="menuitemradio" + aria-checked + lang; arrow keys, Home/End; focus returns to the trigger.
- Mobile menu: keep it usable (popover or inline list).
- Keep setLanguage / localStorage behaviour unchanged; remove the unused CSS of the old select.
Tests: open, select, Escape, outside click, keyboard. Check e2e/ for selectors of the old <select>.
```

## Notes

- Tool/model: Claude Code (Claude Opus 5.5).
- New `globe` and `chevron-down` icons in `Icon.tsx`. Styles in `theme.css` (`.pt-language*`), replacing
  `.pt-language-select`; the menu reuses the themed `.dropdown-menu`/`.dropdown-item` variables.
- On mobile the same popover is used, opening from the left edge of the trigger (the trigger starts its row in
  the hamburger menu); no separate inline list was needed.
- Roving `tabindex` inside the menu; Tab closes it without moving focus back. Native `<button>` handles
  Enter/Space; ArrowDown/ArrowUp on the trigger open the menu on the current/last item.
- `e2e/` had no test using the old `<select>`.
