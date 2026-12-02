import { createElement, StrictMode, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import axios from 'axios';
import { useComments } from '../useComments';
import type { Comment, CommentsPage } from '../../types/comment';

jest.mock('axios', () => {
  const actualAxios = jest.requireActual('axios');
  return {
    __esModule: true,
    default: {
      get: jest.fn(),
      post: jest.fn(),
      put: jest.fn(),
      delete: jest.fn(),
      isAxiosError:
        actualAxios.isAxiosError || ((err: unknown) => Boolean((err as { isAxiosError?: boolean })?.isAxiosError)),
    },
  };
});

const mockedGet = axios.get as jest.Mock;
const mockedPost = axios.post as jest.Mock;
const mockedPut = axios.put as jest.Mock;
const mockedDelete = axios.delete as jest.Mock;

const sampleComment: Comment = {
  id: 1,
  videoId: 42,
  text: 'Root comment',
  author: 'alice',
  createdAt: '2024-05-15T12:00:00Z',
  likeCount: 2,
  likedByMe: false,
  parentId: null,
  replies: [
    {
      id: 2,
      videoId: 42,
      text: 'Reply comment',
      author: 'bob',
      createdAt: '2024-05-15T12:30:00Z',
      likeCount: 1,
      likedByMe: true,
      parentId: 1,
      replies: [],
    },
  ],
};

const mockPage: CommentsPage = {
  content: [sampleComment],
  page: 0,
  size: 10,
  totalElements: 1,
  totalPages: 2,
  last: false,
};

describe('useComments hook', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does nothing and sets loading to false when videoId is undefined', async () => {
    const { result } = renderHook(() => useComments(undefined));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.comments).toEqual([]);
    expect(mockedGet).not.toHaveBeenCalled();
  });

  it('fetches comments successfully on mount', async () => {
    mockedGet.mockResolvedValueOnce({ data: mockPage });

    const { result } = renderHook(() => useComments(42));

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.comments).toHaveLength(1);
    expect(result.current.comments[0].text).toBe('Root comment');
    expect(result.current.hasMore).toBe(true);
    expect(result.current.totalElements).toBe(1);
  });

  it('handles error when fetching comments fails', async () => {
    mockedGet.mockRejectedValueOnce(new Error('Network error'));

    const { result } = renderHook(() => useComments(42));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Failed to load comments');
  });

  it('adds a new comment and prepends it to the list', async () => {
    mockedGet.mockResolvedValueOnce({ data: mockPage });
    const newComment: Comment = {
      id: 3,
      videoId: 42,
      text: 'Brand new',
      author: 'alice',
      createdAt: '2024-05-15T13:00:00Z',
      likeCount: 0,
      likedByMe: false,
      parentId: null,
      replies: [],
    };
    mockedPost.mockResolvedValueOnce({ data: newComment });

    const { result } = renderHook(() => useComments(42));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      const added = await result.current.addComment('Brand new');
      expect(added.text).toBe('Brand new');
    });

    expect(result.current.comments).toHaveLength(2);
    expect(result.current.comments[0].id).toBe(3);
    expect(result.current.totalElements).toBe(2);
  });

  it('adds a reply and nests it under the correct comment', async () => {
    mockedGet.mockResolvedValueOnce({ data: mockPage });
    const newReply: Comment = {
      id: 4,
      videoId: 42,
      text: 'Another reply',
      author: 'alice',
      createdAt: '2024-05-15T13:05:00Z',
      likeCount: 0,
      likedByMe: false,
      parentId: 1,
      replies: [],
    };
    mockedPost.mockResolvedValueOnce({ data: newReply });

    const { result } = renderHook(() => useComments(42));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.addReply(1, 'Another reply');
    });

    const root = result.current.comments.find((c) => c.id === 1);
    expect(root?.replies).toHaveLength(2);
    expect(root?.replies[1].id).toBe(4);
  });

  it('toggles like for root comment (unliked -> liked)', async () => {
    mockedGet.mockResolvedValueOnce({ data: mockPage });
    mockedPut.mockResolvedValueOnce({
      data: { commentId: 1, likeCount: 3, likedByMe: true },
    });

    const { result } = renderHook(() => useComments(42));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.toggleLike(1);
    });

    const root = result.current.comments.find((c) => c.id === 1);
    expect(root?.likeCount).toBe(3);
    expect(root?.likedByMe).toBe(true);
  });

  it('toggles like for nested reply (liked -> unliked)', async () => {
    mockedGet.mockResolvedValueOnce({ data: mockPage });
    mockedDelete.mockResolvedValueOnce({
      data: { commentId: 2, likeCount: 0, likedByMe: false },
    });

    const { result } = renderHook(() => useComments(42));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.toggleLike(2);
    });

    const root = result.current.comments.find((c) => c.id === 1);
    const reply = root?.replies.find((r) => r.id === 2);
    expect(reply?.likeCount).toBe(0);
    expect(reply?.likedByMe).toBe(false);
  });

  it('loads more comments and reloads', async () => {
    mockedGet.mockResolvedValueOnce({ data: mockPage });
    const secondPage: CommentsPage = {
      content: [
        {
          id: 5,
          videoId: 42,
          text: 'Second page',
          author: 'charlie',
          createdAt: '2024-05-15T14:00:00Z',
          likeCount: 0,
          likedByMe: false,
          parentId: null,
          replies: [],
        },
      ],
      page: 1,
      size: 10,
      totalElements: 2,
      totalPages: 2,
      last: true,
    };
    mockedGet.mockResolvedValueOnce({ data: secondPage });

    const { result } = renderHook(() => useComments(42));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.loadMore();
    });

    expect(result.current.comments).toHaveLength(2);
    expect(result.current.hasMore).toBe(false);

    // Test reload
    mockedGet.mockResolvedValueOnce({ data: mockPage });
    await act(async () => {
      await result.current.reload();
    });
    expect(result.current.comments).toHaveLength(1);
  });

  describe('offset pagination after posting or deleting', () => {
    // A server with 25 root comments (ids 1..25, newest first), answering page/size like the backend
    let server: Comment[];
    const root = (id: number): Comment => ({ ...sampleComment, id, text: `Comment ${id}`, replies: [] });
    const serve = (url: string) => {
      const params = new URL(url, 'http://localhost').searchParams;
      const page = Number(params.get('page'));
      const size = Number(params.get('size'));
      const content = server.slice(page * size, (page + 1) * size);
      const totalPages = Math.ceil(server.length / size);
      return Promise.resolve({
        data: { content, page, size, totalElements: server.length, totalPages, last: page >= totalPages - 1 },
      });
    };

    beforeEach(() => {
      server = Array.from({ length: 25 }, (_, i) => root(25 - i));
      mockedGet.mockImplementation(serve);
      mockedDelete.mockImplementation((url: string) => {
        const id = Number(url.split('/').pop());
        server = server.filter((c) => c.id !== id);
        return Promise.resolve({ data: {} });
      });
    });

    it('does not skip the comment that moves back after deleting one', async () => {
      const { result } = renderHook(() => useComments(42));
      await waitFor(() => expect(result.current.comments).toHaveLength(10));

      await act(async () => {
        await result.current.deleteComment(20);
      });
      await act(async () => {
        await result.current.loadMore();
      });

      // 25 - 1 deleted: all of 25..6 except 20, in order, nothing skipped or repeated
      const expected = Array.from({ length: 20 }, (_, i) => 25 - i).filter((id) => id !== 20);
      expected.push(5);
      expect(result.current.comments.map((c) => c.id)).toEqual(expected);

      await act(async () => {
        await result.current.loadMore();
      });
      expect(result.current.comments.map((c) => c.id)).toEqual(
        Array.from({ length: 24 }, (_, i) => 25 - i)
          .filter((id) => id !== 20)
          .concat(1)
      );
      expect(result.current.hasMore).toBe(false);
    });

    it('fills a gap larger than a page after many deletions', async () => {
      const { result } = renderHook(() => useComments(42));
      await waitFor(() => expect(result.current.comments).toHaveLength(10));

      for (const id of [25, 24, 23, 22, 21, 20, 19, 18, 17, 16, 15]) {
        await act(async () => {
          await result.current.deleteComment(id);
        });
      }
      expect(result.current.comments).toHaveLength(0);

      await act(async () => {
        await result.current.loadMore();
      });
      expect(result.current.comments.map((c) => c.id)).toEqual(Array.from({ length: 14 }, (_, i) => 14 - i));
    });

    it('needs no extra request when posts and deletions cancel out', async () => {
      mockedPost.mockImplementation((_url: string, body: { text: string }) => {
        const created = { ...root(100), text: body.text };
        server = [created, ...server];
        return Promise.resolve({ data: created });
      });
      const { result } = renderHook(() => useComments(42));
      await waitFor(() => expect(result.current.comments).toHaveLength(10));

      await act(async () => {
        await result.current.addComment('New');
      });
      await act(async () => {
        await result.current.deleteComment(18);
      });
      mockedGet.mockClear();
      await act(async () => {
        await result.current.loadMore();
      });

      expect(mockedGet).toHaveBeenCalledTimes(1);
      const ids = result.current.comments.map((c) => c.id);
      expect(ids).toEqual([100, ...Array.from({ length: 20 }, (_, i) => 25 - i).filter((id) => id !== 18)]);
    });
  });

  it('edits a root comment and updates it in the list', async () => {
    mockedGet.mockResolvedValueOnce({ data: mockPage });
    mockedPut.mockResolvedValueOnce({
      data: { ...sampleComment, text: 'Edited root text' },
    });

    const { result } = renderHook(() => useComments(42));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      const updated = await result.current.editComment(1, 'Edited root text');
      expect(updated.text).toBe('Edited root text');
    });

    expect(result.current.comments[0].text).toBe('Edited root text');
    expect(result.current.comments[0].replies).toHaveLength(1);
  });

  it('edits a nested reply and updates it in the list', async () => {
    mockedGet.mockResolvedValueOnce({ data: mockPage });
    mockedPut.mockResolvedValueOnce({
      data: { ...sampleComment.replies[0], text: 'Edited reply text' },
    });

    const { result } = renderHook(() => useComments(42));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      const updated = await result.current.editComment(2, 'Edited reply text');
      expect(updated.text).toBe('Edited reply text');
    });

    expect(result.current.comments[0].replies[0].text).toBe('Edited reply text');
  });

  it('deletes a nested reply and updates comments and counts', async () => {
    mockedGet.mockResolvedValueOnce({ data: mockPage });
    mockedDelete.mockResolvedValueOnce({ status: 204 });

    const { result } = renderHook(() => useComments(42));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.deleteComment(2);
    });

    expect(mockedDelete).toHaveBeenCalledWith(expect.stringContaining('/comments/2'), expect.any(Object));
    expect(result.current.comments[0].replies).toHaveLength(0);
    expect(result.current.addedCount).toBe(-1);
    expect(result.current.totalElements).toBe(0);
  });

  it('deletes a root comment and cascades removal of root and replies', async () => {
    mockedGet.mockResolvedValueOnce({ data: mockPage });
    mockedDelete.mockResolvedValueOnce({ status: 204 });

    const { result } = renderHook(() => useComments(42));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.deleteComment(1);
    });

    expect(mockedDelete).toHaveBeenCalledWith(expect.stringContaining('/comments/1'), expect.any(Object));
    expect(result.current.comments).toHaveLength(0);
    expect(result.current.addedCount).toBe(-2);
    expect(result.current.totalElements).toBe(0);
  });

  it('subtracts the counters only once under StrictMode', async () => {
    mockedGet.mockResolvedValueOnce({ data: { ...mockPage, totalElements: 5 } });
    mockedDelete.mockResolvedValueOnce({ status: 204 });
    const wrapper = ({ children }: { children: ReactNode }) => createElement(StrictMode, null, children);

    const { result } = renderHook(() => useComments(42), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.deleteComment(2);
    });

    expect(result.current.comments[0].replies).toHaveLength(0);
    expect(result.current.addedCount).toBe(-1);
    expect(result.current.totalElements).toBe(4);
  });
});
