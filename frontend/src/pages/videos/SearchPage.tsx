import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import VideoCatalog from './VideoCatalog';

/** Results page for `/search?q=`; an empty query lists every video. */
const SearchPage: React.FC = () => {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const query = (searchParams.get('q') ?? '').trim();

  return (
    <>
      <h1 className="h4 mb-4">{query ? t('search.resultsFor', { query }) : t('search.allVideos')}</h1>
      {/* key: a new query remounts the list so it starts again from page 0 */}
      <VideoCatalog
        key={query}
        query={query}
        emptyMessage={query ? t('search.noResults', { query }) : t('catalog.empty')}
      />
    </>
  );
};

export default SearchPage;
