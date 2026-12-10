import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import GoogleLoginButton from '../../components/auth/GoogleLoginButton';
import { redirectFromState } from '../../utils/redirect';
import { errorMsg, msg, renderMessage, type Message } from '../../i18n/messages';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const RegisterPage: React.FC = () => {
  const { t } = useTranslation();
  const { register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [description, setDescription] = useState('');

  const [errorMessage, setError] = useState<Message | null>(null);

  const error = renderMessage(errorMessage);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();

    if (!trimmedUsername || trimmedUsername.length < 3) {
      setError(msg('register.usernameTooShort'));
      return;
    }

    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setError(msg('register.emailInvalid'));
      return;
    }

    if (!password || password.length < 8) {
      setError(msg('register.passwordTooShort'));
      return;
    }

    setIsLoading(true);
    try {
      await register({
        username: trimmedUsername,
        email: trimmedEmail,
        password,
        avatarUrl: avatarUrl.trim() || undefined,
        description: description.trim() || undefined,
      });
      navigate(redirectFromState(location.state) ?? '/', { replace: true });
    } catch (err: unknown) {
      // Known 400/409 messages (username/email taken, invalid email...) become field-specific translated texts
      setError(errorMsg(err, 'register.failed'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-12 col-sm-10 col-md-8 col-lg-6">
          <div className="card shadow-sm border-0">
            <div className="card-body p-4">
              <h2 className="card-title text-center mb-4">{t('register.title')}</h2>

              {error && (
                <div className="alert alert-danger" role="alert">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate>
                <div className="mb-3">
                  <label htmlFor="username" className="form-label">
                    {t('register.username')} <span className="text-danger">*</span>
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    id="username"
                    name="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={t('register.usernamePlaceholder')}
                    disabled={isLoading}
                    autoComplete="username"
                  />
                </div>

                <div className="mb-3">
                  <label htmlFor="email" className="form-label">
                    {t('register.email')} <span className="text-danger">*</span>
                  </label>
                  <input
                    type="email"
                    className="form-control"
                    id="email"
                    name="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    disabled={isLoading}
                    autoComplete="email"
                  />
                </div>

                <div className="mb-3">
                  <label htmlFor="password" className="form-label">
                    {t('register.password')} <span className="text-danger">*</span>
                  </label>
                  <input
                    type="password"
                    className="form-control"
                    id="password"
                    name="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('register.passwordPlaceholder')}
                    disabled={isLoading}
                    autoComplete="new-password"
                  />
                </div>

                <div className="mb-3">
                  <label htmlFor="avatarUrl" className="form-label">
                    {t('register.avatarUrl')} <span className="text-muted">{t('register.optional')}</span>
                  </label>
                  <input
                    type="url"
                    className="form-control"
                    id="avatarUrl"
                    name="avatarUrl"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://example.com/avatar.jpg"
                    disabled={isLoading}
                  />
                </div>

                <div className="mb-4">
                  <label htmlFor="description" className="form-label">
                    {t('register.description')} <span className="text-muted">{t('register.optional')}</span>
                  </label>
                  <textarea
                    className="form-control"
                    id="description"
                    name="description"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={t('register.descriptionPlaceholder')}
                    disabled={isLoading}
                  />
                </div>

                <button type="submit" className="btn btn-primary btn-lg w-100" disabled={isLoading}>
                  {isLoading ? t('register.submitting') : t('register.submit')}
                </button>
              </form>

              <GoogleLoginButton />

              <div className="text-center mt-3">
                <span className="text-muted">{t('register.haveAccount')} </span>
                <Link to="/login" state={location.state}>
                  {t('register.loginLink')}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
