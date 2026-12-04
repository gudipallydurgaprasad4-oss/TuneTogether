import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Heart,
  Radio,
  Upload,
  LogOut,
  Camera,
  Shield,
  Loader2,
  Play,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../services/api';
import { Song, UploadItem } from '../types';
import { Avatar } from '../components/Avatar';
import { SongCard } from '../components/SongCard';
import { formatDurationVerbose } from '../utils/format';

interface ProfileResponse {
  user: {
    id: string;
    username: string;
    email: string;
    avatar: string;
    role: 'user' | 'admin';
    totalListeningSeconds: number;
    favourites: Song[];
    recentlyPlayed: Array<{ songId: Song; playedAt: string }>;
  };
  createdRooms: Array<{
    roomId: string;
    name: string;
    visibility: string;
    isActive: boolean;
    participants: unknown[];
    createdAt: string;
  }>;
  uploads: UploadItem[];
}

export function ProfilePage() {
  const { user, logout, setUser, toggleFavourite } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const loadProfile = async () => {
    try {
      const data = await apiRequest<ProfileResponse>('/users/profile');
      setProfile(data);
      setNewUsername(data.user.username);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load profile', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      if (newUsername.trim()) fd.append('username', newUsername.trim());
      if (avatarFile) fd.append('avatar', avatarFile);

      const res = await apiRequest<{ user: typeof user }>('/users/profile', {
        method: 'PATCH',
        body: fd,
      });
      if (res.user) setUser(res.user);
      showToast('Profile updated', 'success');
      setEditing(false);
      loadProfile();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-bg-main flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand-purple" />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-bg-main px-4 py-6 pb-24">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/home')}
            className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="w-4 h-4" />
            Home
          </button>
          <div className="flex items-center gap-2">
            {user?.role === 'admin' && (
              <button
                onClick={() => navigate('/admin')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-brand-purple/20 text-brand-light text-xs font-semibold"
              >
                <Shield className="w-4 h-4" />
                Admin Panel
              </button>
            )}
            <button
              onClick={() => {
                logout();
                navigate('/auth');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-bg-card hover:bg-status-error/20 text-text-secondary hover:text-red-300 text-xs font-semibold transition"
            >
              <LogOut className="w-4 h-4" />
              Log Out
            </button>
          </div>
        </div>

        {/* Profile Card */}
        {profile && (
          <div className="rounded-3xl bg-bg-secondary p-6 border border-white/5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <Avatar src={profile.user.avatar} name={profile.user.username} size="xl" />
                <div>
                  <h1 className="text-2xl font-bold text-text-primary">{profile.user.username}</h1>
                  <p className="text-xs text-text-secondary">{profile.user.email}</p>
                  <div className="flex items-center gap-4 mt-2 text-xs text-brand-light">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {formatDurationVerbose(profile.user.totalListeningSeconds)} listened
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Heart className="w-3.5 h-3.5" />
                      {profile.user.favourites.length} favourites
                    </span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setEditing((e) => !e)}
                className="px-4 py-2.5 rounded-xl bg-bg-card hover:bg-[#303030] text-sm font-semibold text-text-primary transition self-start sm:self-center"
              >
                {editing ? 'Cancel' : 'Edit Profile'}
              </button>
            </div>

            {editing && (
              <form onSubmit={handleSave} className="pt-4 border-t border-white/5 space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-text-secondary mb-1">Username</label>
                    <input
                      type="text"
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      className="w-full rounded-xl bg-bg-input px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-brand-purple"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-text-secondary mb-1">New Avatar</label>
                    <label className="flex items-center gap-2 rounded-xl bg-bg-input px-3.5 py-2.5 text-sm text-text-secondary cursor-pointer hover:text-text-primary">
                      <Camera className="w-4 h-4 text-brand-light" />
                      <span className="truncate">{avatarFile ? avatarFile.name : 'Choose image...'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-brand-purple hover:bg-brand-hover text-sm font-semibold text-white transition"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </form>
            )}
          </div>
        )}

        {/* Created Jams */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
            <Radio className="w-4 h-4 text-brand-light" />
            Created Jams ({profile?.createdRooms.length || 0})
          </h2>
          {profile?.createdRooms.length ? (
            <div className="grid sm:grid-cols-2 gap-3">
              {profile.createdRooms.map((room) => (
                <div
                  key={room.roomId}
                  onClick={() => room.isActive && navigate(`/room/${room.roomId}`)}
                  className={`rounded-2xl bg-bg-card p-4 border border-white/5 flex items-center justify-between ${
                    room.isActive ? 'cursor-pointer hover:bg-[#2c2c2c]' : 'opacity-60'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-text-primary truncate">{room.name}</p>
                    <p className="text-xs text-text-muted mt-0.5">
                      {room.roomId} · {room.visibility} · {room.isActive ? 'Active' : 'Ended'}
                    </p>
                  </div>
                  {room.isActive && <Play className="w-4 h-4 text-brand-light shrink-0" />}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-text-muted rounded-2xl bg-bg-card p-4">
              You have not hosted any Jam rooms yet.
            </p>
          )}
        </section>

        {/* Favourites */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
            <Heart className="w-4 h-4 text-brand-light" />
            Favourite Songs ({profile?.user.favourites.length || 0})
          </h2>
          {profile?.user.favourites.length ? (
            <div className="space-y-2">
              {profile.user.favourites.map((song) => (
                <SongCard
                  key={song._id}
                  song={song}
                  compact
                  isFavourite
                  onToggleFavourite={async (s) => {
                    await toggleFavourite(s._id);
                    loadProfile();
                  }}
                />
              ))}
            </div>
          ) : (
            <p className="text-xs text-text-muted rounded-2xl bg-bg-card p-4">
              Tap the heart icon on any song to save it here.
            </p>
          )}
        </section>

        {/* Recently Played */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
            <Clock className="w-4 h-4 text-brand-light" />
            Recently Played
          </h2>
          {profile?.user.recentlyPlayed.length ? (
            <div className="space-y-2">
              {profile.user.recentlyPlayed.map((item, idx) => (
                <SongCard
                  key={`${item.songId._id}-${idx}`}
                  song={item.songId}
                  compact
                  isFavourite={user?.favourites.includes(item.songId._id)}
                  onToggleFavourite={async (s) => {
                    await toggleFavourite(s._id);
                    loadProfile();
                  }}
                />
              ))}
            </div>
          ) : (
            <p className="text-xs text-text-muted rounded-2xl bg-bg-card p-4">
              No listening history recorded yet.
            </p>
          )}
        </section>

        {/* Uploaded Songs */}
        <section className="space-y-3">
          <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
            <Upload className="w-4 h-4 text-brand-light" />
            Uploaded Songs ({profile?.uploads.length || 0})
          </h2>
          {profile?.uploads.length ? (
            <div className="space-y-2">
              {profile.uploads.map((u) =>
                u.songId ? <SongCard key={u._id} song={u.songId} compact /> : null
              )}
            </div>
          ) : (
            <p className="text-xs text-text-muted rounded-2xl bg-bg-card p-4">
              Upload your own original or licensed tracks from the Home dashboard.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
