import { Play, Pause, Plus, Heart, Clock } from 'lucide-react';
import { Song } from '../types';
import { resolveMediaUrl } from '../services/api';
import { formatTime } from '../utils/format';

interface SongCardProps {
  song: Song;
  isPlaying?: boolean;
  isFavourite?: boolean;
  onPlay?: (song: Song) => void;
  onAddToQueue?: (song: Song) => void;
  onToggleFavourite?: (song: Song) => void;
  compact?: boolean;
}

export function SongCard({
  song,
  isPlaying,
  isFavourite,
  onPlay,
  onAddToQueue,
  onToggleFavourite,
  compact = false,
}: SongCardProps) {
  const hasAudio = Boolean(song.audioUrl);
  const artwork = resolveMediaUrl(song.artworkUrl);

  if (compact) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-bg-card p-2.5 hover:bg-[#2d2d2d] transition group">
        <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-bg-input shrink-0">
          {artwork && (
            <img src={artwork} alt={song.title} className="w-full h-full object-cover" />
          )}
          {hasAudio && onPlay && (
            <button
              onClick={() => onPlay(song)}
              className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition"
              aria-label={`Play ${song.title}`}
            >
              {isPlaying ? (
                <Pause className="w-5 h-5 text-white fill-white" />
              ) : (
                <Play className="w-5 h-5 text-white fill-white" />
              )}
            </button>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-text-primary truncate">{song.title}</p>
            {!hasAudio && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-bg-input text-text-muted shrink-0">
                Pending Audio
              </span>
            )}
          </div>
          <p className="text-xs text-text-secondary truncate">
            {song.artist} · {song.language} · {song.genre}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span className="hidden sm:inline text-xs text-text-muted mr-1">
            {formatTime(song.duration)}
          </span>
          {onToggleFavourite && (
            <button
              onClick={() => onToggleFavourite(song)}
              className={`p-2 rounded-xl transition ${
                isFavourite ? 'text-brand-light' : 'text-text-muted hover:text-text-primary'
              }`}
              aria-label="Toggle favourite"
            >
              <Heart className={`w-4 h-4 ${isFavourite ? 'fill-brand-purple text-brand-purple' : ''}`} />
            </button>
          )}
          {hasAudio && onPlay && (
            <button
              onClick={() => onPlay(song)}
              className="p-2 rounded-xl bg-brand-purple hover:bg-brand-hover text-white transition"
              aria-label="Play song"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-white" />}
            </button>
          )}
          {hasAudio && onAddToQueue && (
            <button
              onClick={() => onAddToQueue(song)}
              className="p-2 rounded-xl bg-bg-input hover:bg-brand-purple text-text-primary transition"
              title="Add to Jam queue"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-bg-card p-3 hover:bg-[#2c2c2c] transition flex flex-col">
      <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-bg-input mb-3">
        {artwork && (
          <img src={artwork} alt={song.title} className="w-full h-full object-cover" />
        )}
        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-semibold text-brand-light backdrop-blur-sm">
          {song.language}
        </span>
        {hasAudio ? (
          onPlay && (
            <button
              onClick={() => onPlay(song)}
              className="absolute bottom-2 right-2 w-10 h-10 rounded-full bg-brand-purple hover:bg-brand-hover text-white flex items-center justify-center shadow-lg transition transform active:scale-95"
              aria-label={`Play ${song.title}`}
            >
              {isPlaying ? (
                <Pause className="w-5 h-5" />
              ) : (
                <Play className="w-5 h-5 fill-white ml-0.5" />
              )}
            </button>
          )
        ) : (
          <div className="absolute bottom-2 right-2 px-2 py-1 rounded-full bg-black/75 text-[10px] text-text-muted flex items-center gap-1">
            <Clock className="w-3 h-3" />
            <span>Slot</span>
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <h4 className="text-sm font-semibold text-text-primary truncate">{song.title}</h4>
        <p className="text-xs text-text-secondary truncate mt-0.5">{song.artist}</p>
      </div>

      <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-white/5">
        <span className="text-[11px] text-text-muted truncate">{song.genre}</span>
        <div className="flex items-center gap-1">
          {onToggleFavourite && (
            <button
              onClick={() => onToggleFavourite(song)}
              className="p-1.5 rounded-lg text-text-muted hover:text-brand-light transition"
              aria-label="Favourite"
            >
              <Heart className={`w-4 h-4 ${isFavourite ? 'fill-brand-purple text-brand-purple' : ''}`} />
            </button>
          )}
          {hasAudio && onAddToQueue && (
            <button
              onClick={() => onAddToQueue(song)}
              className="p-1.5 rounded-lg bg-bg-input hover:bg-brand-purple text-text-secondary hover:text-white transition"
              title="Add to Jam queue"
            >
              <Plus className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
