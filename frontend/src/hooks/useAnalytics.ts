import { useCallback, useEffect, useState } from 'react';
import { UserAnalytics } from '../types/analytics';
import { analyticsService } from '../services/analyticsService';
import { useAuth } from './useAuth';
import { useTranslation } from 'react-i18next';
import { errorMsg, renderMessage, type Message } from '../i18n/messages';

export interface UseAnalyticsResult {
  analytics: UserAnalytics | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export const useAnalytics = (): UseAnalyticsResult => {
  // Re-render on language changes so stored messages are translated again
  useTranslation();
  const { token, isAuthenticated } = useAuth();
  const [analytics, setAnalytics] = useState<UserAnalytics | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setError] = useState<Message | null>(null);
  const error = renderMessage(errorMessage);

  const fetchAnalytics = useCallback(async () => {
    if (!isAuthenticated) {
      setAnalytics(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await analyticsService.getMyAnalytics(token);
      setAnalytics(data);
    } catch (err) {
      setError(errorMsg(err, 'errors.load.analytics'));
    } finally {
      setLoading(false);
    }
  }, [token, isAuthenticated]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  return { analytics, loading, error, refresh: fetchAnalytics };
};
