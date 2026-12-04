import { useEffect, useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Trash2,
  Plus,
  Search,
  Vote,
  Music2,
  Upload,
} from 'lucide-react';
import { QueueItem, Song, UploadItem } from '../../types';
import { apiRequest, resolveMediaUrl } from '../../services/api';
import { formatTime } from '../../utils/format';

interface QueuePanelProps {
  currentSong: Song | null;
  queue: QueueItem[];
  currentUserId?: string;
  isHost: boolean;
  onAddSong: (songId: string) => void;
  onRemoveItem: (queueItemId: string) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onVoteRemove: (queueItemId: string) => void;
}

export function QueuePanel({
  currentSong,
  queue,
  currentUserId,
  isHost,
  onAddSong,
  onRemoveItem,
  onReorder,
  onVoteRemove,
}: QueuePanelProps) {
  const [subTab, setSubTab] = useState<'queue' | 'browse' | 'uploads'>('queue');
  const [search, setSearch] = useState('');
  const [catalogue, setCatalogue] = useState<Song[]>([]);
  const [uploads, setUploads] = useState<UploadItem[]>([]);

  useEffect(() => {
    if (subTab === 'browse') {
      const q = search.trim() ? `&q=${encodeURIComponent(search.trim())}` : '';
      apiRequest<{ songs: Song[] }>(`/songs?playableOnly=true&limit=20${q}`)
        .then((res) => setCatalogue(res.songs))
        .catch(() => {});
    } else if (subTab === 'uploads') {
      apiRequest<{ uploads: UploadItem[] }>('/uploads/mine')
        .then((res) => setUploads(res.uploads))
        .catch(() => {});
    }
  }, [subTab, search]);

  return (
    <div className="flex-1 min-h-0 flex flex-col space-y-3">
      <div className="flex items-center gap-2">
        <button
          onClick={() => setSubTab('queue')}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
            subTab === 'queue'
              ? 'bg-brand-purple text-white'
              : 'bg-bg-card text-text-secondary'
          }`}
        >
          Up Next ({queue.length})
        </button>
        <button
          onClick={() => setSubTab('browse')}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1 ${
            subTab === 'browse'
              ? 'bg-brand-purple text-white'
              : 'bg-bg-card text-text-secondary'
          }`}
        >
          <Plus className="w-3.5 h-3.5" /> Add Songs
        </button>
        <button
          onClick={() => setSubTab('uploads')}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1 ${
            subTab === 'uploads'
              ? 'bg-brand-purple text-white'
              : 'bg-bg-card text-text-secondary'
          }`}
        >
          <Upload className="w-3.5 h-3.5" /> My Uploads
        </button>
      </div>

      {subTab === 'queue' && (
        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
          {currentSong && (
            <div className="rounded-2xl bg-brand-purple/15 border border-brand-purple/30 p-3 flex items-center gap-3">
              <img
                src={resolveMediaUrl(currentSong.artworkUrl)}
                alt={currentSong.title}
                className="w-11 h-11 rounded-xl object-cover shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase text-brand-light">Now Playing</p>
                <p className="text-sm font-semibold text-text-primary truncate">
                  {currentSong.title}
                </p>
                <p className="text-xs text-text-secondary truncate">{currentSong.artist}</p>
              </div>
              <span className="text-xs text-text-muted">{formatTime(currentSong.duration)}</span>
            </div>
          )}

          {queue.length === 0 ? (
            <div className="rounded-2xl bg-bg-card p-6 text-center">
              <Music2 className="w-8 h-8 text-text-muted mx-auto mb-2" />
              <p className="text-sm font-medium text-text-primary">Shared queue is empty</p>
              <p className="text-xs text-text-muted mt-1">
                Switch to "Add Songs" or "My Uploads" to queue tracks for everyone.
              </p>
            </div>
          ) : (
            queue.map((item, idx) => {
              const canRemove = isHost || item.addedBy === currentUserId;
              return (
                <div
                  key={item._id}
                  className="flex items-center gap-2.5 rounded-2xl bg-bg-card p-2.5 border border-white/5"
                >
                  <span className="w-5 text-center text-xs text-text-muted font-medium">
                    {idx + 1}
                  </span>
                  <img
                    src={resolveMediaUrl(item.song.artworkUrl)}
                    alt={item.song.title}
                    className="w-10 h-10 rounded-xl object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-text-primary truncate">
                      {item.song.title}
                    </p>
                    <p className="text-[11px] text-text-secondary truncate">
                      {item.song.artist} · Added by {item.addedByName}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {idx > 0 && (
                      <button
                        onClick={() => onReorder(idx, idx - 1)}
                        className="p-1.5 rounded-lg bg-bg-input hover:bg-[#353535] text-text-secondary"
                        title="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {idx < queue.length - 1 && (
                      <button
                        onClick={() => onReorder(idx, idx + 1)}
                        className="p-1.5 rounded-lg bg-bg-input hover:bg-[#353535] text-text-secondary"
                        title="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => onVoteRemove(item._id)}
                      className="p-1.5 rounded-lg bg-bg-input hover:bg-brand-purple/30 text-brand-light"
                      title="Vote to remove"
                    >
                      <Vote className="w-3.5 h-3.5" />
                    </button>
                    {canRemove && (
                      <button
                        onClick={() => onRemoveItem(item._id)}
                        className="p-1.5 rounded-lg bg-bg-input hover:bg-status-error/20 text-text-muted hover:text-status-error"
                        title="Remove from queue"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {subTab === 'browse' && (
        <div className="flex-1 min-h-0 flex flex-col space-y-2.5">
          <div className="flex items-center gap-2 rounded-xl bg-bg-input px-3 py-2">
            <Search className="w-4 h-4 text-text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search catalogue to add..."
              className="w-full bg-transparent text-xs text-text-primary placeholder:text-text-muted focus:outline-none"
            />
          </div>
          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {catalogue.map((song) => (
              <div
                key={song._id}
                className="flex items-center gap-3 rounded-2xl bg-bg-card p-2.5"
              >
                <img
                  src={resolveMediaUrl(song.artworkUrl)}
                  alt={song.title}
                  className="w-10 h-10 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-text-primary truncate">{song.title}</p>
                  <p className="text-[11px] text-text-secondary truncate">
                    {song.artist} · {song.language} · {song.genre}
                  </p>
                </div>
                <button
                  onClick={() => onAddSong(song._id)}
                  className="px-3 py-1.5 rounded-xl bg-brand-purple hover:bg-brand-hover text-xs font-semibold text-white shrink-0"
                >
                  Add
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'uploads' && (
        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {uploads.length === 0 ? (
            <p className="text-xs text-text-muted text-center py-8">
              You have no uploaded songs yet. Upload tracks from the Home screen.
            </p>
          ) : (
            uploads.map((u) =>
              u.songId ? (
                <div key={u._id} className="flex items-center gap-3 rounded-2xl bg-bg-card p-2.5">
                  <img
                    src={resolveMediaUrl(u.artworkUrl)}
                    alt={u.title}
                    className="w-10 h-10 rounded-xl object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-text-primary truncate">{u.title}</p>
                    <p className="text-[11px] text-text-secondary truncate">
                      {u.artist} · {u.language}
                    </p>
                  </div>
                  <button
                    onClick={() => onAddSong(u.songId._id)}
                    className="px-3 py-1.5 rounded-xl bg-brand-purple hover:bg-brand-hover text-xs font-semibold text-white shrink-0"
                  >
                    Queue
                  </button>
                </div>
              ) : null
            )
          )}
        </div>
      )}
    </div>
  );
}
