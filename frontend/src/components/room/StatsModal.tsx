import { useEffect, useState } from 'react';
import { BarChart3, Clock, Disc3, Heart, Trophy, Users, X, Loader2 } from 'lucide-react';
import { apiRequest, resolveMediaUrl } from '../../services/api';
import { RoomStatsData } from '../../types';
import { formatDurationVerbose } from '../../utils/format';
import { Avatar } from '../Avatar';

interface StatsModalProps {
  open: boolean;
  roomId: string;
  onClose: () => void;
}

export function StatsModal({ open, roomId, onClose }: StatsModalProps) {
  const [stats, setStats] = useState<RoomStatsData | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !roomId) return;
    setLoading(true);
    apiRequest<{ stats: RoomStatsData }>(`/rooms/${roomId}/stats`)
      .then((res) => setStats(res.stats))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open, roomId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 sm:p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-bg-secondary p-6 border border-white/10 shadow-2xl max-h-[88dvh] overflow-y-auto space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-brand-light" />
            <h3 className="text-lg font-bold text-text-primary">Room Listening Statistics</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-bg-card text-text-muted hover:text-text-primary"
            aria-label="Close statistics"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading || !stats ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-brand-purple" />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-bg-card p-4">
                <p className="text-xs text-text-muted flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-brand-light" /> Total Listening Time
                </p>
                <p className="text-xl font-bold text-text-primary mt-1">
                  {formatDurationVerbose(stats.totalListeningSeconds)}
                </p>
              </div>
              <div className="rounded-2xl bg-bg-card p-4">
                <p className="text-xs text-text-muted flex items-center gap-1.5">
                  <Disc3 className="w-3.5 h-3.5 text-brand-light" /> Songs Played
                </p>
                <p className="text-xl font-bold text-text-primary mt-1">
                  {stats.songsPlayedCount}
                </p>
              </div>
              <div className="rounded-2xl bg-bg-card p-4">
                <p className="text-xs text-text-muted flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-status-online" /> Participants
                </p>
                <p className="text-xl font-bold text-text-primary mt-1">
                  {stats.participantCount} online{' '}
                  <span className="text-xs font-normal text-text-muted">
                    ({stats.totalParticipantsJoined} total)
                  </span>
                </p>
              </div>
              <div className="rounded-2xl bg-bg-card p-4">
                <p className="text-xs text-text-muted flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-pink-400" /> Reactions Received
                </p>
                <p className="text-xl font-bold text-text-primary mt-1">
                  {stats.reactionsCount}
                </p>
              </div>
            </div>

            {stats.mostPlayedSong && (
              <div className="rounded-2xl bg-bg-card p-4 space-y-2">
                <p className="text-xs font-semibold text-brand-light">Most Played Song</p>
                <div className="flex items-center gap-3">
                  <img
                    src={resolveMediaUrl(stats.mostPlayedSong.song.artworkUrl)}
                    alt={stats.mostPlayedSong.song.title}
                    className="w-11 h-11 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-text-primary truncate">
                      {stats.mostPlayedSong.song.title}
                    </p>
                    <p className="text-xs text-text-secondary truncate">
                      {stats.mostPlayedSong.song.artist}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-text-muted">
                    {stats.mostPlayedSong.plays} play(s)
                  </span>
                </div>
              </div>
            )}

            {stats.mostActiveParticipant && (
              <div className="rounded-2xl bg-bg-card p-4 space-y-2">
                <p className="text-xs font-semibold text-brand-light flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5" /> Most Active Participant
                </p>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Avatar
                      src={stats.mostActiveParticipant.user.avatar}
                      name={stats.mostActiveParticipant.user.username}
                      size="sm"
                    />
                    <span className="text-sm font-semibold text-text-primary">
                      {stats.mostActiveParticipant.user.username}
                    </span>
                  </div>
                  <span className="text-xs text-text-muted">
                    {stats.mostActiveParticipant.actions} interactions
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-semibold text-text-muted uppercase tracking-wider">
                Listening History
              </p>
              {stats.listeningHistory.length === 0 ? (
                <p className="text-xs text-text-muted rounded-2xl bg-bg-card p-4">
                  Listening history will appear as songs are played in this Jam.
                </p>
              ) : (
                <div className="space-y-2">
                  {stats.listeningHistory.slice(0, 8).map((item) => (
                    <div
                      key={item._id}
                      className="flex items-center justify-between rounded-xl bg-bg-card px-3 py-2 text-xs"
                    >
                      <span className="text-text-primary font-medium truncate">
                        {item.songId?.title || 'Track'}
                      </span>
                      <span className="text-text-muted shrink-0 ml-2">
                        {new Date(item.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
