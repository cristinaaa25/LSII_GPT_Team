import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from '../ThemeProvider';
import { useTheme } from '../../hooks/useTheme';
import { THEME_STORAGE_KEY } from '../../utils/theme';

type ChangeListener = (event: MediaQueryListEvent) => void;

const mockMatchMedia = (prefersDark: boolean) => {
  const listeners: ChangeListener[] = [];
  const removeEventListener = jest.fn();
  window.matchMedia = jest.fn().mockImplementation((query: string) => ({
    matches: prefersDark && query.includes('dark'),
    media: query,
    addEventListener: (_event: string, listener: ChangeListener) => listeners.push(listener),
    removeEventListener,
  }));
  return {
    removeEventListener,
    emit: (matches: boolean) =>
      act(() => {
        listeners.forEach((listener) => listener({ matches } as MediaQueryListEvent));
      }),
  };
};

const ThemeConsumer = () => {
  const { theme, toggleTheme, setTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme-value">{theme}</span>
      <button type="button" onClick={toggleTheme}>
        Toggle
      </button>
      <button type="button" onClick={() => setTheme('dark')}>
        Set dark
      </button>
      <button type="button" onClick={() => setTheme('light')}>
        Set light
      </button>
    </div>
  );
};

describe('ThemeProvider', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-bs-theme');
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    jest.restoreAllMocks();
  });

  it('initializes from stored localStorage preference over system preference', () => {
    mockMatchMedia(true);
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');

    render(
      <ThemeProvider>
        <ThemeConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme-value')).toHaveTextContent('light');
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('light');
  });

  it('falls back to prefers-color-scheme when no stored theme exists', () => {
    mockMatchMedia(true);

    render(
      <ThemeProvider>
        <ThemeConsumer />
      </ThemeProvider>
    );

    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('persists changes from toggleTheme and setTheme to localStorage and data-bs-theme', () => {
    mockMatchMedia(false);

    render(
      <ThemeProvider>
        <ThemeConsumer />
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Toggle' }));
    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: 'Set light' }));
    expect(screen.getByTestId('theme-value')).toHaveTextContent('light');
    expect(document.documentElement.getAttribute('data-bs-theme')).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');

    fireEvent.click(screen.getByRole('button', { name: 'Set dark' }));
    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('follows matchMedia changes in both directions only while no preference is stored and cleans up on unmount', () => {
    const media = mockMatchMedia(false);

    const { unmount } = render(
      <ThemeProvider>
        <ThemeConsumer />
      </ThemeProvider>
    );

    media.emit(true);
    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');

    media.emit(false);
    expect(screen.getByTestId('theme-value')).toHaveTextContent('light');

    // Once the user picks a theme, OS changes no longer override it
    fireEvent.click(screen.getByRole('button', { name: 'Set dark' }));
    media.emit(false);
    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');

    unmount();
    expect(media.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('throws when useTheme is called outside ThemeProvider', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<ThemeConsumer />)).toThrow('useTheme must be used within a ThemeProvider');
  });
});
