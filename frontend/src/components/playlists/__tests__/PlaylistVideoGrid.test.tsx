import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PlaylistVideoGrid from '../PlaylistVideoGrid';
import type { PlaylistVideo } from '../../../types/playlist';

const makeVideo = (id: number, addedAt = new Date().toISOString()): PlaylistVideo => ({
  id,
  title: `Video ${id}`,
  author: `Author ${id}`,
  duration: 125,
  views: 200,
  thumbnail: `${id}.webp`,
  addedAt,
});

describe('PlaylistVideoGrid', () => {
  it('renders video cards, formatted timestamps, and handles invalid addedAt gracefully', () => {
    const onRemove = jest.fn();
    render(
      <MemoryRouter>
        <PlaylistVideoGrid
          sectionLabel="Saved videos"
          videos={[makeVideo(1), makeVideo(2, 'not-a-date')]}
          addedLabel={(ago) => `Added ${ago}`}
          removeText="Remove"
          removingText="Removing..."
          removeAriaLabel={(title) => `Remove ${title}`}
          onRemove={onRemove}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('region', { name: 'Saved videos' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Video 1' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Video 2' })).toBeInTheDocument();
    expect(screen.getAllByText(/^Added /)).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Remove Video 1' }));
    expect(onRemove).toHaveBeenCalledWith(1);
  });

  it('disables only the remove button for ids currently in removingIds', () => {
    render(
      <MemoryRouter>
        <PlaylistVideoGrid
          sectionLabel="Saved videos"
          videos={[makeVideo(1), makeVideo(2)]}
          addedLabel={(ago) => `Added ${ago}`}
          removeText="Remove"
          removingText="Removing..."
          removeAriaLabel={(title) => `Remove ${title}`}
          removingIds={new Set([1])}
          onRemove={jest.fn()}
        />
      </MemoryRouter>
    );

    const removingButton = screen.getByRole('button', { name: 'Remove Video 1' });
    const idleButton = screen.getByRole('button', { name: 'Remove Video 2' });

    expect(removingButton).toBeDisabled();
    expect(removingButton).toHaveTextContent('Removing...');
    expect(idleButton).toBeEnabled();
    expect(idleButton).toHaveTextContent('Remove');
  });

  it('renders load-more error alert and handles pagination button states', () => {
    const onLoadMore = jest.fn();
    const { rerender } = render(
      <MemoryRouter>
        <PlaylistVideoGrid
          sectionLabel="Saved videos"
          videos={[makeVideo(1)]}
          addedLabel={(ago) => `Added ${ago}`}
          removeText="Remove"
          removingText="Removing..."
          removeAriaLabel={(title) => `Remove ${title}`}
          onRemove={jest.fn()}
          hasMore
          loadMoreError="Failed to load more"
          onLoadMore={onLoadMore}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load more');
    const loadMoreButton = screen.getByRole('button', { name: 'Load more' });
    expect(loadMoreButton).toBeEnabled();
    fireEvent.click(loadMoreButton);
    expect(onLoadMore).toHaveBeenCalledTimes(1);

    rerender(
      <MemoryRouter>
        <PlaylistVideoGrid
          sectionLabel="Saved videos"
          videos={[makeVideo(1)]}
          addedLabel={(ago) => `Added ${ago}`}
          removeText="Remove"
          removingText="Removing..."
          removeAriaLabel={(title) => `Remove ${title}`}
          onRemove={jest.fn()}
          hasMore
          loadingMore
          onLoadMore={onLoadMore}
        />
      </MemoryRouter>
    );

    const loadingButton = screen.getByRole('button', { name: 'Loading...' });
    expect(loadingButton).toBeDisabled();
  });

  it('hides Load more when hasMore is false or onLoadMore is omitted', () => {
    render(
      <MemoryRouter>
        <PlaylistVideoGrid
          sectionLabel="Saved videos"
          videos={[makeVideo(1)]}
          addedLabel={(ago) => `Added ${ago}`}
          removeText="Remove"
          removingText="Removing..."
          removeAriaLabel={(title) => `Remove ${title}`}
          onRemove={jest.fn()}
          hasMore
        />
      </MemoryRouter>
    );

    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });
});
