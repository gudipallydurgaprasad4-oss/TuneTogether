import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Headphones, Lock, Users, Music2, Loader2, AlertTriangle } from 'lucide-react';
import { apiRequest, resolveMediaUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Song } from '../types';
import { Avatar } from '../components/Avatar';

interface RoomPreview {
  roomId: string;
  name: string;
  description: string;
  hostName: string;
  hostAvatar: string;
  visibility: 'public' | 'private';
  requiresPassword: boolean;
  isFull: boolean;
  isKicked: boolean;
  participantCount: number;
  maxParticipants: number;
  participantsPreview: Array<{ userId: string; username: string; avatar: string }>;
  currentSong: Song | null;
  isPlaying: boolean;
}

export function JoinSessionPage() {
  const { roomId: paramRoomId } = useParams();
  const [inputCode, setInputCode] = useState(paramRoomId || '');
  const [preview, setPreview] = useState<RoomPreview | null>(null);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  const { user } = useAuth();
  const navigate = useNavigate();

  const extractRoomCode = (raw: string): string => {
    const trimmed = raw.trim();
    const match = trimmed.match(/\/join\/([A-Za-z0-9_-]+)/i);
    if (match) return match[1].toUpperCase();
    return trimmed.toUpperCase();
  };

  const fetchPreview = async (rawCode: string) => {
    const code = extractRoomCode(rawCode);
    if (!code) return;
    setLoading(true);
    setError('');
    setPreview(null);
    try {
      const res = await apiRequest<{ room: RoomPreview }>(`/rooms/${code}`);
      setPreview(res.room);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to find Jam room');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (paramRoomId) {
      setInputCode(paramRoomId.toUpperCase());
      fetchPreview(paramRoomId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramRoomId]);

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    fetchPreview(inputCode);
  };

  const handleJoin = async () => {
    if (!preview) return;
    if (!user) {
      navigate('/auth', { state: { from: `/join/${preview.roomId}` } });
      return;
    }

    setJoining(true);
    setError('');
    try {
      await apiRequest(`/rooms/${preview.roomId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ password }),
      });
      navigate(`/room/${preview.roomId}`, { state: { roomPassword: password } });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to join room');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-dvh bg-bg-main px-4 py-6 pb-24">
      <div className="max-w-lg mx-auto">
        <button
          onClick={() => navigate('/home')}
          className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary mb-5"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </button>

        <div className="rounded-3xl bg-bg-secondary p-6 shadow-xl border border-white/5 space-y-5">
          <div>
            <h1 className="text-xl font-bold text-text-primary">Join a Jam Session</h1>
            <p className="text-xs text-text-secondary mt-1">
              Enter a Room ID or paste an invitation link from your friend.
            </p>
          </div>

          <form onSubmit={handleLookup} className="flex gap-2">
            <input
              type="text"
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value)}
              placeholder="e.g. ABCD1234 or https://.../join/ABCD1234"
              className="flex-1 rounded-xl bg-bg-input px-4 py-3 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-purple"
            />
            <button
              type="submit"
              disabled={loading || !inputCode.trim()}
              className="px-5 py-3 rounded-xl bg-brand-purple hover:bg-brand-hover disabled:opacity-50 text-sm font-semibold text-white transition"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Find'}
            </button>
          </form>

          {error && (
            <div className="flex items-start gap-2.5 rounded-2xl bg-status-error/15 border border-status-error/30 px-4 py-3 text-xs sm:text-sm text-red-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {preview && (
            <div className="rounded-2xl bg-bg-card p-5 space-y-4 border border-white/5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand-light uppercase tracking-wider">
                    <Headphones className="w-3.5 h-3.5" /> Room {preview.roomId}
                  </span>
                  <h2 className="text-lg font-bold text-text-primary mt-1">{preview.name}</h2>
                  {preview.description && (
                    <p className="text-xs text-text-secondary mt-1">{preview.description}</p>
                  )}
                </div>
                <span className="px-2.5 py-1 rounded-full bg-bg-input text-xs font-medium text-text-secondary flex items-center gap-1 shrink-0">
                  <Users className="w-3.5 h-3.5 text-status-online" />
                  {preview.participantCount}/{preview.maxParticipants}
                </span>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <Avatar src={preview.hostAvatar} name={preview.hostName} size="sm" />
                <div className="text-xs">
                  <p className="text-text-muted">Hosted by</p>
                  <p className="font-semibold text-text-primary">{preview.hostName}</p>
                </div>
              </div>

              {preview.currentSong && (
                <div className="flex items-center gap-3 rounded-xl bg-bg-secondary p-3">
                  <div className="w-11 h-11 rounded-lg bg-bg-input overflow-hidden shrink-0 flex items-center justify-center">
                    {preview.currentSong.artworkUrl ? (
                      <img
                        src={resolveMediaUrl(preview.currentSong.artworkUrl)}
                        alt={preview.currentSong.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Music2 className="w-5 h-5 text-brand-light" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] text-brand-light font-medium">Currently Playing</p>
                    <p className="text-sm font-semibold text-text-primary truncate">
                      {preview.currentSong.title}
                    </p>
                    <p className="text-xs text-text-secondary truncate">
                      {preview.currentSong.artist}
                    </p>
                  </div>
                </div>
              )}

              {preview.requiresPassword && !preview.isFull && !preview.isKicked && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-text-secondary mb-1.5">
                    <Lock className="w-3.5 h-3.5 text-brand-light" /> Room Password Required
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter room password"
                    className="w-full rounded-xl bg-bg-input px-4 py-2.5 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-purple"
                  />
                </div>
              )}

              {preview.isKicked ? (
                <div className="rounded-xl bg-status-error/15 px-4 py-3 text-xs text-red-300">
                  You were removed from this Jam by the host and cannot rejoin.
                </div>
              ) : preview.isFull ? (
                <div className="rounded-xl bg-status-warning/15 px-4 py-3 text-xs text-amber-300">
                  This Jam room has reached its maximum participant limit.
                </div>
              ) : (
                <button
                  onClick={handleJoin}
                  disabled={joining}
                  className="w-full rounded-xl bg-brand-purple hover:bg-brand-hover disabled:opacity-60 py-3.5 text-sm font-semibold text-white transition flex items-center justify-center gap-2"
                >
                  {joining && <Loader2 className="w-4 h-4 animate-spin" />}
                  {user ? 'Join Jam' : 'Sign In to Join Jam'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
