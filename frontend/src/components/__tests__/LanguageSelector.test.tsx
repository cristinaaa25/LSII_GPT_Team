import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import i18n, { LANGUAGE_STORAGE_KEY } from '../../i18n';
import { AuthContext, AuthContextType } from '../../context/AuthContext';
import { ThemeProvider } from '../../context/ThemeProvider';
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

const choose = async (language: string) => {
  await act(async () => {
    fireEvent.change(screen.getByRole('combobox', { name: /Language|Idioma/ }), { target: { value: language } });
  });
};

describe('LanguageSelector', () => {
  afterEach(async () => {
    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    await act(async () => {
      await i18n.changeLanguage('en');
    });
  });

  it('lists the three languages in their own names with English selected', () => {
    render(<LanguageSelector />);

    const select = screen.getByRole('combobox', { name: 'Language' });
    expect(select).toHaveValue('en');
    expect(
      within(select)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['English', 'Español', 'Català']);
  });

  it('switches the header texts, saves the choice and updates <html lang>', async () => {
    renderHeader();
    expect(screen.getByRole('link', { name: 'Log In' })).toBeInTheDocument();

    await choose('es');
    expect(screen.getByRole('link', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Registrarse' })).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Buscar vídeos')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Idioma' })).toHaveValue('es');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('es');
    expect(document.documentElement.lang).toBe('es');

    await choose('ca');
    expect(screen.getByRole('link', { name: 'Inicia la sessió' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Obre o tanca el menú' })).toBeInTheDocument();
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('ca');
    expect(document.documentElement.lang).toBe('ca');
  });

  it('keeps the chosen language when the header is mounted again', async () => {
    const { unmount } = renderHeader();
    await choose('ca');
    unmount();

    renderHeader();
    expect(screen.getByRole('combobox', { name: 'Idioma' })).toHaveValue('ca');
    expect(screen.getByRole('link', { name: "Registra't" })).toBeInTheDocument();
  });

  it('ignores values that are not supported languages', async () => {
    render(<LanguageSelector />);
    await act(async () => {
      fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'fr' } });
    });
    expect(i18n.language).toBe('en');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();
  });

  it('is inside the collapsible menu, so it is reachable from the mobile hamburger button', () => {
    renderHeader();

    const menu = document.getElementById('main-navigation');
    expect(menu).not.toBeNull();
    expect(within(menu as HTMLElement).getByRole('combobox', { name: 'Language' })).toBeInTheDocument();

    const toggle = screen.getByRole('button', { name: 'Toggle navigation' });
    expect(toggle).toHaveAttribute('aria-controls', 'main-navigation');
    fireEvent.click(toggle);
    expect(menu).toHaveClass('show');
  });
});
