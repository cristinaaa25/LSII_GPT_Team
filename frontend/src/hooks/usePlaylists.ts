import { useCallback, useEffect, useState } from 'react';
import { playlistService, subscribeLikedVideosChanged } from '../services/playlistService';
import type { LikedVideosSummary, PlaylistSummary } from '../types/playlist';
import { useTranslation } from 'react-i18next';
import { errorMsg, renderMessage, type Message } from '../i18n/messages';

interface UsePlaylistsResult {
  playlists: PlaylistSummary[];
  likedSummary: LikedVideosSummary | null;
  loading: boolean;
  error: string | null;
  createPlaylist: (name: string) => Promise<PlaylistSummary>;
  renamePlaylist: (id: number, name: string) => Promise<PlaylistSummary>;
  deletePlaylist: (id: number) => Promise<void>;
  refresh: () => Promise<void>;
}

/** Current user's playlists ("Watch later" first) and liked-videos summary with create, rename, and delete actions. */
export const usePlaylists = (): UsePlaylistsResult => {
  // Re-render on language changes so stored messages are translated again
  useTranslation();
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [likedSummary, setLikedSummary] = useState<LikedVideosSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setError] = useState<Message | null>(null);
  const error = renderMessage(errorMessage);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [playlistsData, summaryData] = await Promise.all([
        playlistService.getMyPlaylists(),
        playlistService.getLikedVideosSummary(),
      ]);
      setPlaylists(playlistsData);
      setLikedSummary(summaryData ?? null);
    } catch (err) {
      setError(errorMsg(err, 'errors.load.playlists'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return subscribeLikedVideosChanged(() => {
      void refresh();
    });
  }, [refresh]);

  const createPlaylist = useCallback(async (name: string): Promise<PlaylistSummary> => {
    const created = await playlistService.createPlaylist(name);
    setPlaylists((prev) => [...prev, created]);
    return created;
  }, []);

  const renamePlaylist = useCallback(async (id: number, name: string): Promise<PlaylistSummary> => {
    const updated = await playlistService.renamePlaylist(id, name);
    setPlaylists((prev) => prev.map((pl) => (pl.id === id ? updated : pl)));
    return updated;
  }, []);

  const deletePlaylist = useCallback(async (id: number): Promise<void> => {
    await playlistService.deletePlaylist(id);
    setPlaylists((prev) => prev.filter((pl) => pl.id !== id));
  }, []);

  return {
    playlists,
    likedSummary,
    loading,
    error,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    refresh,
  };
};
