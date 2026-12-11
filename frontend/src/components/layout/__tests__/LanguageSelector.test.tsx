import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import i18n, { LANGUAGE_STORAGE_KEY } from '../../../i18n';
import { AuthContext, AuthContextType } from '../../../context/AuthContext';
import { ThemeProvider } from '../../../context/ThemeProvider';
import Header from '../Header';
import LanguageSelector from '../LanguageSelector';

const anonymous: AuthContextType = {
  user: null,
  token: null,
  isAuthenticated: false,
  isLoading: false,
  login: jest.fn(),
  register: jest.fn(),
  loginWithToken: jest.fn(),
  logout: jest.fn(),
};

const renderHeader = () =>
  render(
    <ThemeProvider>
      <AuthContext.Provider value={anonymous}>
        <MemoryRouter>
          <Header />
        </MemoryRouter>
      </AuthContext.Provider>
    </ThemeProvider>
  );

const trigger = () => screen.getByRole('button', { name: /^(Language|Idioma)$/ });

const choose = async (languageName: string) => {
  fireEvent.click(trigger());
  await act(async () => {
    fireEvent.click(screen.getByRole('menuitemradio', { name: new RegExp(languageName) }));
  });
};

describe('LanguageSelector', () => {
  afterEach(async () => {
    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  });

  it('shows a closed menu button with the current language code', () => {
    render(<LanguageSelector />);

    const button = trigger();
    expect(button).toHaveTextContent('EN');
    expect(button).toHaveAttribute('aria-haspopup', 'menu');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button.querySelector('[data-icon="globe"]')).not.toBeNull();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('opens a menu listing the languages in their own names with the current one checked and focused', () => {
    render(<LanguageSelector />);
    fireEvent.click(trigger());

    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('menu', { name: 'Language' });
    expect(trigger()).toHaveAttribute('aria-controls', menu.id);
    const items = within(menu).getAllByRole('menuitemradio');
    expect(items.map((item) => item.querySelector('.pt-language-name')?.textContent)).toEqual([
      'English',
      'Español',
      'Català',
    ]);
    expect(items.map((item) => item.getAttribute('lang'))).toEqual(['en', 'es', 'ca']);
    expect(items.map((item) => item.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false']);
    expect(items[0].querySelector('[data-icon="check"]')).not.toBeNull();
    expect(items[1].querySelector('[data-icon="check"]')).toBeNull();
    expect(items[0]).toHaveFocus();
  });

  it('switches the header texts, saves the choice, updates <html lang> and closes the menu', async () => {
    renderHeader();
    expect(screen.getByRole('link', { name: 'Log In' })).toBeInTheDocument();

    await choose('Español');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveTextContent('ES');
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Registrarse' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Buscar vídeos')).toBeInTheDocument();
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('es');
    expect(document.documentElement.lang).toBe('es');

    await choose('Català');
    expect(screen.getByRole('link', { name: 'Inicia la sessió' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Obre o tanca el menú' })).toBeInTheDocument();
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('ca');
    expect(document.documentElement.lang).toBe('ca');
  });

  it('keeps the chosen language when the header is mounted again', async () => {
    const { unmount } = renderHeader();
    await choose('Català');
    unmount();

    renderHeader();
    expect(trigger()).toHaveTextContent('CA');
    expect(screen.getByRole('link', { name: "Registra't" })).toBeInTheDocument();
  });

  it('choosing the current language just closes the menu', async () => {
    render(<LanguageSelector />);
    await choose('English');

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(i18n.language).toBe('en');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
  });

  it('closes with Escape and returns focus to the button without changing the language', () => {
    render(<LanguageSelector />);
    fireEvent.click(trigger());

    fireEvent.keyDown(screen.getByRole('menuitemradio', { name: /English/ }), { key: 'Escape' });

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(trigger()).toHaveFocus();
    expect(i18n.language).toBe('en');
  });

  it('closes on a click outside but not on a click inside, and toggles with the button', () => {
    render(
      <div>
        <LanguageSelector />
        <p>Outside</p>
      </div>
    );
    fireEvent.click(trigger());

    fireEvent.mouseDown(screen.getByRole('menu'));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByText('Outside'));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    fireEvent.click(trigger());
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.click(trigger());
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('supports arrow keys, Home and End, and Tab closes the menu', () => {
    render(<LanguageSelector />);

    fireEvent.keyDown(trigger(), { key: 'ArrowUp' });
    const item = (name: string) => screen.getByRole('menuitemradio', { name: new RegExp(name) });
    expect(item('Català')).toHaveFocus();

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' });
    expect(item('English')).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowDown' });
    expect(item('Español')).toHaveFocus();
    expect(item('Español')).toHaveAttribute('tabindex', '0');
    expect(item('English')).toHaveAttribute('tabindex', '-1');
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowUp' });
    expect(item('English')).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'ArrowUp' });
    expect(item('Català')).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Home' });
    expect(item('English')).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'End' });
    expect(item('Català')).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'a' });
    expect(screen.getByRole('menu')).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Tab' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    fireEvent.keyDown(trigger(), { key: 'ArrowDown' });
    expect(item('English')).toHaveFocus();
  });

  it('is inside the collapsible menu, so it is reachable from the mobile hamburger button', () => {
    renderHeader();

    const menu = document.getElementById('main-navigation');
    expect(menu).not.toBeNull();
    expect(within(menu as HTMLElement).getByRole('button', { name: 'Language' })).toBeInTheDocument();

    const toggle = screen.getByRole('button', { name: 'Toggle navigation' });
    expect(toggle).toHaveAttribute('aria-controls', 'main-navigation');
    fireEvent.click(toggle);
    expect(menu).toHaveClass('show');
  });
});
