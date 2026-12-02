import { useCallback, useEffect, useState } from 'react';
import type { CategoryCount } from '../types/video';
import { videoService } from '../services/videoService';
import { useTranslation } from 'react-i18next';
import { errorMsg, renderMessage, type Message } from '../i18n/messages';

export interface UseCategoriesResult {
  categories: CategoryCount[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useCategories(enabled = true): UseCategoriesResult {
  // Re-render on language changes so stored messages are translated again
  useTranslation();
  const [categories, setCategories] = useState<CategoryCount[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [errorMessage, setError] = useState<Message | null>(null);
  const error = renderMessage(errorMessage);

  const fetchCategories = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError(null);
    try {
      const data = await videoService.getCategories();
      setCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(errorMsg(err, 'errors.load.categories'));
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (enabled) {
      void fetchCategories();
    }
  }, [enabled, fetchCategories]);

  return { categories, loading, error, refresh: fetchCategories };
}
