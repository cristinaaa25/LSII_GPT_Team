import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { translateError } from '../i18n/errors';
import GoogleLoginButton from './GoogleLoginButton';

// Error codes the backend sends after a failed Google login (/login?error=<code>)
const GOOGLE_ERRORS = new Map<string, string>([
  ['google', 'login.googleFailed'],
  ['google_email_exists', 'login.googleEmailExists'],
]);

export const LoginPage: React.FC = () => {
  const { t } = useTranslation();
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // Only known codes are shown: the query string itself is never rendered
  const googleErrorKey = GOOGLE_ERRORS.get(searchParams.get('error') ?? '');
  const [error, setError] = useState<string | null>(googleErrorKey ? t(googleErrorKey) : null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError(t('login.emailOrUsernameRequired'));
      return;
    }
    if (!password) {
      setError(t('login.passwordRequired'));
      return;
    }

    setIsLoading(true);
    try {
      await login({ email: email.trim(), password });
      const from = (location.state as { from?: { pathname?: string } })?.from?.pathname || '/';
      navigate(from, { replace: true });
    } catch (err: unknown) {
      setError(translateError(err, 'login.failed', { byStatus: { 401: 'errors.field.invalidCredentials' } }));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-12 col-sm-10 col-md-8 col-lg-5">
          <div className="card shadow-sm border-0">
            <div className="card-body p-4">
              <h2 className="card-title text-center mb-4">{t('login.title')}</h2>

              {error && (
                <div className="alert alert-danger" role="alert">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate>
                <div className="mb-3">
                  <label htmlFor="email" className="form-label">
                    {t('login.emailOrUsername')}
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    id="email"
                    name="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('login.emailOrUsernamePlaceholder')}
                    disabled={isLoading}
                    autoComplete="username"
                  />
                </div>

                <div className="mb-4">
                  <label htmlFor="password" className="form-label">
                    {t('login.password')}
                  </label>
                  <input
                    type="password"
                    className="form-control"
                    id="password"
                    name="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('login.passwordPlaceholder')}
                    disabled={isLoading}
                    autoComplete="current-password"
                  />
                </div>

                <button type="submit" className="btn btn-primary btn-lg w-100" disabled={isLoading}>
                  {isLoading ? t('login.submitting') : t('login.submit')}
                </button>
              </form>

              <GoogleLoginButton />

              <div className="text-center mt-3">
                <span className="text-muted">{t('login.noAccount')} </span>
                <Link to="/register">{t('login.registerLink')}</Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
