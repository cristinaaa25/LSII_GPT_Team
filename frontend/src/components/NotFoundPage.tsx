import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

interface Props {
  title?: string;
  message?: string;
  linkText?: string;
}

export const NotFoundPage: React.FC<Props> = ({ title, message, linkText }) => {
  const { t } = useTranslation();
  return (
    <div className="alert alert-warning my-4 text-center not-found-page" role="alert">
      <h2 className="h4 alert-heading">{title ?? t('notFound.title')}</h2>
      <p className="mb-3">{message ?? t('notFound.message')}</p>
      <Link to="/" className="btn btn-primary">
        {linkText ?? t('notFound.backHome')}
      </Link>
    </div>
  );
};

export default NotFoundPage;
