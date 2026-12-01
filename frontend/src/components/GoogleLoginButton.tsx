import React from 'react';
import { useTranslation } from 'react-i18next';
import { getEnv } from '../utils/Env';

/**
 * Starts Google login. It is a full-page link (not an API call): the backend redirects the browser to Google,
 * and Google back to the backend, which finally redirects to /auth/callback with our JWT.
 */
export const GoogleLoginButton: React.FC = () => {
  const { t } = useTranslation();
  const href = `${getEnv().API_DOMAIN}/oauth2/authorization/google`;

  return (
    <>
      <div className="d-flex align-items-center my-3 text-muted">
        <hr className="flex-grow-1" />
        <span className="px-2 small">{t('auth.or')}</span>
        <hr className="flex-grow-1" />
      </div>
      <a href={href} className="btn btn-soft btn-lg w-100">
        {t('auth.continueWithGoogle')}
      </a>
    </>
  );
};

export default GoogleLoginButton;
