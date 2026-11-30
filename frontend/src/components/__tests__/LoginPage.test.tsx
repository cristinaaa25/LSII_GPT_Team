import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axios from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LoginPage from '../LoginPage';
import { AuthProvider } from '../../context/AuthProvider';

jest.mock('axios', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

const mockedPost = axios.post as jest.Mock;

describe('LoginPage', () => {
  beforeEach(() => {
    localStorage.clear();
    mockedPost.mockReset();
  });

  const renderLoginPage = (initialRoute = '/login') => {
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

  it('renders login form elements and links', () => {
    renderLoginPage();

    expect(screen.getByRole('heading', { name: /Log In to ProTube/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Email or Username/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Log In$/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Register/i })).toHaveAttribute('href', '/register');
  });

  it('validates required fields on client side before submission', async () => {
    renderLoginPage();

    fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or username is required');
    expect(mockedPost).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Email or Username/i), { target: { value: 'alice@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Password is required');
    expect(mockedPost).not.toHaveBeenCalled();
  });

  it('submits valid credentials, sets token, and redirects to home', async () => {
    mockedPost.mockResolvedValueOnce({
      data: {
        token: 'token-abc-123',
        user: { id: 1, username: 'alice', email: 'alice@example.com', avatarUrl: null, description: null },
      },
    });

    renderLoginPage();

    fireEvent.change(screen.getByLabelText(/Email or Username/i), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'password123' } });

    fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));

    await waitFor(() => {
      expect(screen.getByText('Home Page Content')).toBeInTheDocument();
    });

    expect(localStorage.getItem('protube_token')).toBe('token-abc-123');
    expect(mockedPost).toHaveBeenCalledWith('other/auth/login', {
      email: 'alice@example.com',
      password: 'password123',
    });
  });

  it('displays server error message when credentials are wrong', async () => {
    mockedPost.mockRejectedValueOnce({
      response: {
        status: 401,
        data: {
          detail: 'Invalid credentials',
        },
      },
    });

    renderLoginPage();

    fireEvent.change(screen.getByLabelText(/Email or Username/i), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'wrongpass' } });

    fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email/username or password.');
    expect(screen.queryByText('Home Page Content')).not.toBeInTheDocument();
  });

  it('displays generic error message when an Error is thrown', async () => {
    mockedPost.mockRejectedValueOnce(new Error('Network failure'));

    renderLoginPage();

    fireEvent.change(screen.getByLabelText(/Email or Username/i), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Login failed. Please check your credentials.');
  });

  it('displays fallback error message when unknown error is thrown', async () => {
    mockedPost.mockRejectedValueOnce('Something unexpected');

    renderLoginPage();

    fireEvent.change(screen.getByLabelText(/Email or Username/i), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'password123' } });
    fireEvent.click(screen.getByRole('button', { name: /^Log In$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Login failed. Please check your credentials.');
  });

  it('offers Google login linking to the backend', () => {
    renderLoginPage();

    expect(screen.getByRole('link', { name: /Continue with Google/i })).toHaveAttribute(
      'href',
      'http://api.test/oauth2/authorization/google'
    );
  });

  it('explains a failed Google login', () => {
    renderLoginPage('/login?error=google');

    expect(screen.getByRole('alert')).toHaveTextContent('Google sign-in failed. Please try again.');
  });

  it('asks to use the password when the Google email already has an account', () => {
    renderLoginPage('/login?error=google_email_exists');

    expect(screen.getByRole('alert')).toHaveTextContent(
      'An account with this email already exists. Sign in with your password.'
    );
  });

  it('ignores unknown error codes in the URL', () => {
    renderLoginPage('/login?error=constructor');

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
