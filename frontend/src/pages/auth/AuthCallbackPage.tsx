import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { consumePostLoginRedirect } from '../../utils/redirect';

/**
 * Landing page after Google login. The backend sends our JWT in the URL fragment (/auth/callback#token=...),
 * which browsers never send to servers. The token is validated with /me, stored through AuthProvider, and the
 * page is replaced in the history so the token does not stay in the address bar or the back button. Then it goes
 * back to the page remembered by GoogleLoginButton (validated same-origin path), or home.
 */
export const AuthCallbackPage: React.FC = () => {
  const { t } = useTranslation();
  const { loginWithToken } = useAuth();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const handled = useRef(false);

  useEffect(() => {
    // StrictMode runs effects twice in development: use the token only once
    if (handled.current) {
      return;
    }
    handled.current = true;

    const target = consumePostLoginRedirect();
    // On failure the target goes back to the login page, so a retry still returns there
    const failed = () =>
      navigate('/login?error=google', { replace: true, state: target ? { from: { pathname: target } } : undefined });

    const token = new URLSearchParams(hash.replace(/^#/, '')).get('token');
    if (!token) {
      failed();
      return;
    }

    loginWithToken(token)
      .then(() => navigate(target ?? '/', { replace: true }))
      .catch(failed);
  }, [hash, loginWithToken, navigate]);

  return (
    <div className="container py-5 text-center">
      <div className="spinner-border text-primary" role="status" aria-hidden="true" />
      <p className="mt-3 text-muted">{t('auth.signingIn')}</p>
    </div>
  );
};

export default AuthCallbackPage;
