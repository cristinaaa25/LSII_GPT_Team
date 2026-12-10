/**
 * @file LoginPage.test.tsx
 * @description Comprehensive React testing library integration test suite for the LoginPage component.
 * Validates form rendering, client-side validation rules, successful authentication flows and redirection,
 * error handling for invalid credentials, network failures, Google OAuth link rendering, URL error query params,
 * and advanced rate-limiting countdown behaviors simulating HTTP 429 Retry-After headers with fake timers.
 */

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LoginPage from '../LoginPage';
import { AuthProvider } from '../../../context/AuthProvider';
import i18n from '../../../i18n';

// Mock Axios library to intercept HTTP POST requests during testing
jest.mock('axios', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

// Cast mocked axios post function for type safety and test manipulation
const mockedAxiosPostFunction = axios.post as jest.Mock;

describe('LoginPage Component Integration Test Suite', () => {
  /**
   * Clears local storage and resets axios mock call states prior to each test execution.
   */
  beforeEach(() => {
    localStorage.clear();
    mockedAxiosPostFunction.mockReset();
  });

  /**
   * Helper utility rendering the LoginPage component wrapped within MemoryRouter and AuthProvider context.
   *
   * @param {string} initialRoute - The starting route path for the memory router.
   * @returns Rendered component query utilities.
   */
  const renderLoginPageWithRouterContext = (initialRoute = '/login') => {
    return render(
      <MemoryRouter initialEntries={[initialRoute]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<div>Home Page Content</div>} />
            <Route path="/register" element={<div>Register Page Content</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );
  };

  /**
   * Verifies that all expected login form elements, input labels, submit buttons,
   * and registration navigation links render correctly on initial load.
   */
  it('renders login form elements and navigation links successfully', () => {
    renderLoginPageWithRouterContext();

    expect(screen.getByRole('heading', { name: /Log In to ProTube/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Email or Username/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Log In$/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Register/i })).toHaveAttribute('href', '/register');
  });

  /**
   * Verifies client-side validation logic checking required fields before triggering any HTTP post requests.
   */
  it('validates required fields on client side before submission and prevents API calls', async () => {
    renderLoginPageWithRouterContext();

    // Attempt submission with empty fields
    fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or username is required');
    expect(mockedAxiosPostFunction).not.toHaveBeenCalled();

    // Fill email and submit with empty password
    fireEvent.change(screen.getByLabelText(/Email or Username/i), { target: { value: 'alice@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Password is required');
    expect(mockedAxiosPostFunction).not.toHaveBeenCalled();
  });

  /**
   * Verifies successful login submission workflow, token storage in localStorage,
   * and redirection to the home page route.
   */
  it('submits valid credentials, sets authentication token, and redirects to home page', async () => {
    mockedAxiosPostFunction.mockResolvedValueOnce({
      data: {
        token: 'token-abc-123',
        user: { id: 1, username: 'alice', email: 'alice@example.com', avatarUrl: null, description: null },
      },
    });

    renderLoginPageWithRouterContext();

    fireEvent.change(screen.getByLabelText(/Email or Username/i), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'password123' } });

    fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));

    await waitFor(() => {
      expect(screen.getByText('Home Page Content')).toBeInTheDocument();
    });

    expect(localStorage.getItem('protube_token')).toBe('token-abc-123');
    expect(mockedAxiosPostFunction).toHaveBeenCalledWith('other/auth/login', {
      email: 'alice@example.com',
      password: 'password123',
    });
  });

  /**
   * Verifies that server error responses (HTTP 401 Unauthorized) display appropriate error messages.
   */
  it('displays server error message when submitted credentials are invalid', async () => {
    mockedAxiosPostFunction.mockRejectedValueOnce({
      response: {
        status: 401,
        data: {
          detail: 'Invalid credentials',
        },
      },
    });

    renderLoginPageWithRouterContext();

    fireEvent.change(screen.getByLabelText(/Email or Username/i), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'wrongpass' } });

    fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email/username or password.');
    expect(screen.queryByText('Home Page Content')).not.toBeInTheDocument();
  });

  /**
   * Verifies handling of standard Error objects thrown during network requests.
   */
  it('displays generic error message when a standard Error instance is thrown', async () => {
    mockedAxiosPostFunction.mockRejectedValueOnce(new Error('Network failure'));

    renderLoginPageWithRouterContext();

    fireEvent.change(screen.getByLabelText(/Email or Username/i), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Login failed. Please check your credentials.');
  });

  /**
   * Verifies fallback handling when unknown non-Error exceptions are thrown.
   */
  it('displays fallback error message when an unknown error object is thrown', async () => {
    mockedAxiosPostFunction.mockRejectedValueOnce('Something unexpected');

    renderLoginPageWithRouterContext();

    fireEvent.change(screen.getByLabelText(/Email or Username/i), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Login failed. Please check your credentials.');
  });

  /**
   * Verifies correct rendering and configuration of the Google login OAuth link.
   */
  it('offers Google login link pointing correctly to backend authorization endpoint', () => {
    renderLoginPageWithRouterContext();

    expect(screen.getByRole('link', { name: /Continue with Google/i })).toHaveAttribute(
      'href',
      'http://api.test/oauth2/authorization/google'
    );
  });

  /**
   * Verifies error banner rendering when redirected back with Google login failure query params.
   */
  it('explains a failed Google login attempt based on URL error parameters', () => {
    renderLoginPageWithRouterContext('/login?error=google');

    expect(screen.getByRole('alert')).toHaveTextContent('Google sign-in failed. Please try again.');
  });

  /**
   * Verifies prompt instructing users to use passwords when Google email conflicts with existing accounts.
   */
  it('asks to use password authentication when Google email already exists in database', () => {
    renderLoginPageWithRouterContext('/login?error=google_email_exists');

    expect(screen.getByRole('alert')).toHaveTextContent(
      'An account with this email already exists. Sign in with your password.'
    );
  });

  /**
   * Verifies that unknown error query parameter codes are safely ignored.
   */
  it('ignores unknown or unrecognized error codes passed in the URL query string', () => {
    renderLoginPageWithRouterContext('/login?error=constructor');

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('translates a validation error already shown when the language changes', async () => {
    renderLoginPageWithRouterContext();
    fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or username is required');

    try {
      await act(async () => {
        await i18n.changeLanguage('es');
      });
      expect(screen.getByRole('alert')).toHaveTextContent('El correo o el nombre de usuario es obligatorio');
    } finally {
      await act(async () => {
        await i18n.changeLanguage('en');
      });
    }
  });

  /**
   * Verifies HTTP 429 rate-limit error handling, dynamic countdown timer formatting,
   * and automatic alert dismissal when timer expires using fake timers.
   */
  it('displays 429 rate-limit message with remaining time and counts down correctly with fake timers', async () => {
    jest.useFakeTimers();
    try {
      mockedAxiosPostFunction.mockRejectedValueOnce({
        response: {
          status: 429,
          headers: { 'retry-after': '62' },
          data: { detail: 'Too many failed login attempts. Please try again in 2 minutes.' },
        },
      });

      renderLoginPageWithRouterContext();

      fireEvent.change(screen.getByLabelText(/Email or Username/i), { target: { value: 'alice@example.com' } });
      fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'wrongpass' } });
      fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));

      // Initial formatted retry-after message
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Too many failed login attempts. Please try again in 1m 02s.'
      );
      // Submitting is blocked while the countdown runs, also with Enter on the form
      expect(screen.getByRole('button', { name: /^Log In$/i })).toBeDisabled();
      fireEvent.submit(screen.getByRole('button', { name: /^Log In$/i }).closest('form') as HTMLFormElement);
      expect(mockedAxiosPostFunction).toHaveBeenCalledTimes(1);

      // Advance timers by 3 seconds (countdown to 59s)
      act(() => {
        jest.advanceTimersByTime(3000);
      });

      expect(screen.getByRole('alert')).toHaveTextContent('Too many failed login attempts. Please try again in 59s.');

      // Advance remaining time to 0; alert should be cleared
      act(() => {
        jest.advanceTimersByTime(59000);
      });

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^Log In$/i })).toBeEnabled();
    } finally {
      jest.useRealTimers();
    }
  });

  /**
   * Verifies fallback rate-limit message when HTTP 429 response lacks Retry-After headers.
   */
  it('falls back to generic 429 rate-limit message when Retry-After header is absent from response', async () => {
    mockedAxiosPostFunction.mockRejectedValueOnce({
      response: {
        status: 429,
        data: {},
      },
    });

    renderLoginPageWithRouterContext();

    fireEvent.change(screen.getByLabelText(/Email or Username/i), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'wrongpass' } });
    fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many requests. Wait a moment and try again.');
  });
});
