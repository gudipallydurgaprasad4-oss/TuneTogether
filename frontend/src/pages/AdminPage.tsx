import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Shield,
  Music,
  Users,
  Radio,
  Upload,
  Flag,
  Plus,
  Trash2,
  Check,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import { apiRequest, uploadWithProgress } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Song, SongGenre, SongLanguage } from '../types';

type AdminTab = 'overview' | 'catalogue' | 'uploads' | 'rooms' | 'users' | 'reports';

export function AdminPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState<{
    usersCount: number;
    activeRoomsCount: number;
    songsCount: number;
    playableSongsCount: number;
    uploadsCount: number;
    openReportsCount: number;
  } | null>(null);

  const [songs, setSongs] = useState<Song[]>([]);
  const [users, setUsers] = useState<Array<{ _id: string; username: string; email: string; role: string }>>([]);
  const [rooms, setRooms] = useState<Array<{ roomId: string; name: string; isActive: boolean; visibility: string; hostId?: { username: string } }>>([]);
  const [uploads, setUploads] = useState<Array<{ _id: string; title: string; artist: string; moderationStatus: string; userId?: { username: string } }>>([]);
  const [reports, setReports] = useState<Array<{ _id: string; targetType: string; targetId: string; reason: string; details: string; status: string; reporterId?: { username: string } }>>([]);

  // Add licensed song form
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [language, setLanguage] = useState<SongLanguage>('Telugu');
  const [genre, setGenre] = useState<SongGenre>('Romantic');
  const [licenseInfo, setLicenseInfo] = useState('Licensed Audio Track');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [addingSong, setAddingSong] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [ov, sg, us, rm, up, rp] = await Promise.all([
        apiRequest<{ overview: typeof overview }>('/admin/overview'),
        apiRequest<{ songs: Song[] }>('/songs?limit=40'),
        apiRequest<{ users: typeof users }>('/admin/users'),
        apiRequest<{ rooms: typeof rooms }>('/admin/rooms'),
        apiRequest<{ uploads: typeof uploads }>('/admin/uploads'),
        apiRequest<{ reports: typeof reports }>('/admin/reports'),
      ]);
      setOverview(ov.overview);
      setSongs(sg.songs);
      setUsers(us.users);
      setRooms(rm.rooms);
      setUploads(up.uploads);
      setReports(rp.reports);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Admin access denied', 'error');
      navigate('/home');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddLicensedSong = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingSong(true);
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('artist', artist.trim());
      fd.append('language', language);
      fd.append('genre', genre);
      fd.append('licenseInformation', licenseInfo.trim());
      fd.append('sourceType', audioFile ? 'licensed' : 'placeholder');
      if (audioFile) fd.append('audio', audioFile);

      await uploadWithProgress('/admin/songs', fd, () => {});
      showToast('Catalogue entry added', 'success');
      setTitle('');
      setArtist('');
      setAudioFile(null);
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add song', 'error');
    } finally {
      setAddingSong(false);
    }
  };

  const handleDeleteSong = async (id: string) => {
    await apiRequest(`/admin/songs/${id}`, { method: 'DELETE' });
    showToast('Song removed from catalogue', 'info');
    loadData();
  };

  const handleModerateUpload = async (id: string, status: 'approved' | 'flagged' | 'removed') => {
    await apiRequest(`/admin/uploads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ moderationStatus: status }),
    });
    showToast(`Upload marked ${status}`, 'info');
    loadData();
  };

  const handleUpdateReport = async (id: string, status: 'resolved' | 'dismissed') => {
    await apiRequest(`/admin/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    showToast(`Report ${status}`, 'success');
    loadData();
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-bg-main flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-brand-purple" />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-bg-main px-4 py-6 pb-20">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/home')}
            className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="w-4 h-4" /> Home
          </button>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-purple/20 text-xs font-bold text-brand-light">
            <Shield className="w-4 h-4" /> Admin Console
          </span>
        </div>

        {/* Navigation Tabs */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar">
          {(['overview', 'catalogue', 'uploads', 'rooms', 'users', 'reports'] as AdminTab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold capitalize whitespace-nowrap transition ${
                tab === t ? 'bg-brand-purple text-white' : 'bg-bg-secondary text-text-secondary'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {tab === 'overview' && overview && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl bg-bg-secondary p-4">
              <p className="text-xs text-text-muted flex items-center gap-1.5"><Users className="w-4 h-4 text-brand-light" /> Users</p>
              <p className="text-2xl font-bold mt-1">{overview.usersCount}</p>
            </div>
            <div className="rounded-2xl bg-bg-secondary p-4">
              <p className="text-xs text-text-muted flex items-center gap-1.5"><Radio className="w-4 h-4 text-status-online" /> Active Jams</p>
              <p className="text-2xl font-bold mt-1">{overview.activeRoomsCount}</p>
            </div>
            <div className="rounded-2xl bg-bg-secondary p-4">
              <p className="text-xs text-text-muted flex items-center gap-1.5"><Music className="w-4 h-4 text-brand-light" /> Total Catalogue</p>
              <p className="text-2xl font-bold mt-1">{overview.songsCount} <span className="text-xs text-text-muted font-normal">({overview.playableSongsCount} playable)</span></p>
            </div>
            <div className="rounded-2xl bg-bg-secondary p-4">
              <p className="text-xs text-text-muted flex items-center gap-1.5"><Upload className="w-4 h-4 text-brand-light" /> User Uploads</p>
              <p className="text-2xl font-bold mt-1">{overview.uploadsCount}</p>
            </div>
            <div className="rounded-2xl bg-bg-secondary p-4">
              <p className="text-xs text-text-muted flex items-center gap-1.5"><Flag className="w-4 h-4 text-status-error" /> Open Reports</p>
              <p className="text-2xl font-bold mt-1">{overview.openReportsCount}</p>
            </div>
          </div>
        )}

        {tab === 'catalogue' && (
          <div className="space-y-6">
            <form onSubmit={handleAddLicensedSong} className="rounded-3xl bg-bg-secondary p-5 space-y-3 border border-white/5">
              <h2 className="text-sm font-bold flex items-center gap-2"><Plus className="w-4 h-4 text-brand-light" /> Add Licensed Catalogue Track</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Song Title" className="rounded-xl bg-bg-input px-3.5 py-2.5 text-sm" />
                <input required value={artist} onChange={(e) => setArtist(e.target.value)} placeholder="Artist" className="rounded-xl bg-bg-input px-3.5 py-2.5 text-sm" />
                <select value={language} onChange={(e) => setLanguage(e.target.value as SongLanguage)} className="rounded-xl bg-bg-input px-3.5 py-2.5 text-sm">
                  <option value="Telugu">Telugu</option>
                  <option value="Hindi">Hindi</option>
                  <option value="English">English</option>
                </select>
                <select value={genre} onChange={(e) => setGenre(e.target.value as SongGenre)} className="rounded-xl bg-bg-input px-3.5 py-2.5 text-sm">
                  <option value="Romantic">Romantic</option>
                  <option value="Item / Party">Item / Party</option>
                  <option value="Action">Action</option>
                  <option value="Drama">Drama</option>
                  <option value="Other">Other</option>
                </select>
                <input required value={licenseInfo} onChange={(e) => setLicenseInfo(e.target.value)} placeholder="License / Rights Info" className="rounded-xl bg-bg-input px-3.5 py-2.5 text-sm" />
                <input type="file" accept="audio/*" onChange={(e) => setAudioFile(e.target.files?.[0] || null)} className="rounded-xl bg-bg-input px-3 py-2 text-xs" />
              </div>
              <button disabled={addingSong} className="px-5 py-2.5 rounded-xl bg-brand-purple text-xs font-semibold text-white">
                {addingSong ? 'Adding...' : 'Add to Catalogue'}
              </button>
            </form>

            <div className="space-y-2">
              {songs.map((s) => (
                <div key={s._id} className="flex items-center justify-between rounded-2xl bg-bg-secondary p-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-text-primary truncate">{s.title} — {s.artist}</p>
                    <p className="text-text-muted">{s.language} · {s.genre} · {s.sourceType}</p>
                  </div>
                  <button onClick={() => handleDeleteSong(s._id)} className="p-2 rounded-xl bg-bg-card hover:bg-status-error/20 text-text-muted hover:text-status-error">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'uploads' && (
          <div className="space-y-2">
            {uploads.length === 0 ? (
              <p className="text-xs text-text-muted">No user uploads yet.</p>
            ) : uploads.map((u) => (
              <div key={u._id} className="flex items-center justify-between rounded-2xl bg-bg-secondary p-3.5 text-xs">
                <div>
                  <p className="font-semibold text-text-primary">{u.title} — {u.artist}</p>
                  <p className="text-text-muted">By {u.userId?.username || 'User'} · Status: {u.moderationStatus}</p>
                </div>
                <div className="flex gap-1.5">
                  <button onClick={() => handleModerateUpload(u._id, 'approved')} className="p-2 rounded-xl bg-status-online/20 text-status-online"><Check className="w-4 h-4" /></button>
                  <button onClick={() => handleModerateUpload(u._id, 'flagged')} className="p-2 rounded-xl bg-status-warning/20 text-status-warning"><AlertTriangle className="w-4 h-4" /></button>
                  <button onClick={() => handleModerateUpload(u._id, 'removed')} className="p-2 rounded-xl bg-status-error/20 text-status-error"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'rooms' && (
          <div className="space-y-2">
            {rooms.map((r) => (
              <div key={r.roomId} className="flex items-center justify-between rounded-2xl bg-bg-secondary p-3.5 text-xs">
                <div>
                  <p className="font-semibold text-text-primary">{r.name} ({r.roomId})</p>
                  <p className="text-text-muted">Host: {r.hostId?.username} · {r.visibility} · {r.isActive ? 'Active' : 'Ended'}</p>
                </div>
                {r.isActive && (
                  <button onClick={() => navigate(`/room/${r.roomId}`)} className="px-3 py-1.5 rounded-xl bg-brand-purple text-white font-semibold">
                    Inspect
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'users' && (
          <div className="space-y-2">
            {users.map((u) => (
              <div key={u._id} className="flex items-center justify-between rounded-2xl bg-bg-secondary p-3.5 text-xs">
                <div>
                  <p className="font-semibold text-text-primary">{u.username}</p>
                  <p className="text-text-muted">{u.email}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-bg-card text-brand-light font-semibold uppercase">{u.role}</span>
              </div>
            ))}
          </div>
        )}

        {tab === 'reports' && (
          <div className="space-y-2">
            {reports.length === 0 ? (
              <p className="text-xs text-text-muted">No reports submitted.</p>
            ) : reports.map((r) => (
              <div key={r._id} className="flex items-center justify-between rounded-2xl bg-bg-secondary p-3.5 text-xs gap-3">
                <div>
                  <p className="font-semibold text-text-primary">{r.reason} ({r.targetType})</p>
                  <p className="text-text-muted">{r.details || 'No extra details'} · Status: {r.status}</p>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button onClick={() => handleUpdateReport(r._id, 'resolved')} className="px-3 py-1.5 rounded-xl bg-status-online/20 text-status-online font-semibold">Resolve</button>
                  <button onClick={() => handleUpdateReport(r._id, 'dismissed')} className="px-3 py-1.5 rounded-xl bg-bg-card text-text-secondary">Dismiss</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
