import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Search,
  PlusCircle,
  LogIn,
  Music2,
  Upload,
  Trash2,
  Play,
  Pause,
  X,
  Radio,
  Users,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, resolveMediaUrl } from '../services/api';
import { Song, SongGenre, SongLanguage, UploadItem } from '../types';
import { Avatar } from '../components/Avatar';
import { SongCard } from '../components/SongCard';
import { SongCardSkeleton, ListRowSkeleton } from '../components/LoadingSkeleton';
import { UploadModal } from '../components/UploadModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { formatTime, getGreeting } from '../utils/format';

const LANGUAGES: Array<'All' | SongLanguage> = ['All', 'Telugu', 'Hindi', 'English'];
const GENRES: Array<'All' | SongGenre> = ['All', 'Romantic', 'Item / Party', 'Action', 'Drama', 'Other'];

interface PublicRoomSummary {
  roomId: string;
  name: string;
  hostName: string;
  participantCount: number;
  maxParticipants: number;
  requiresPassword: boolean;
  currentSong: { title: string; artist: string } | null;
}

export function HomePage() {
  const { user, toggleFavourite } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [trending, setTrending] = useState<Song[]>([]);
  const [songs, setSongs] = useState<Song[]>([]);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [loadingCatalogue, setLoadingCatalogue] = useState(true);
  const [loadingTrending, setLoadingTrending] = useState(true);

  const [selectedLang, setSelectedLang] = useState<'All' | SongLanguage>('All');
  const [selectedGenre, setSelectedGenre] = useState<'All' | SongGenre>('All');
  const [playableOnly, setPlayableOnly] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Song[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('tt_recent_searches') || '[]');
    } catch {
      return [];
    }
  });
  const [searchFocused, setSearchFocused] = useState(false);

  // Modals / Popovers
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UploadItem | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [queuePickerSong, setQueuePickerSong] = useState<Song | null>(null);

  // Solo preview player
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [previewSong, setPreviewSong] = useState<Song | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(t);
  }, [searchQuery]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSuggestions([]);
      return;
    }
    apiRequest<{ suggestions: Song[] }>(
      `/songs/suggestions?q=${encodeURIComponent(searchQuery.trim())}`
    )
      .then((d) => setSuggestions(d.suggestions))
      .catch(() => {});
  }, [searchQuery]);

  const loadInitialData = async () => {
    setLoadingTrending(true);
    try {
      const [trendRes, roomsRes] = await Promise.all([
        apiRequest<{ songs: Song[] }>('/songs?trending=true&playableOnly=true&limit=10'),
        apiRequest<{ rooms: PublicRoomSummary[] }>('/rooms/public'),
      ]);
      setTrending(trendRes.songs);
      setPublicRooms(roomsRes.rooms);
    } catch {
      // ignore initial error
    } finally {
      setLoadingTrending(false);
    }
  };

  const loadUploads = async () => {
    if (!user) {
      setUploads([]);
      return;
    }
    try {
      const res = await apiRequest<{ uploads: UploadItem[] }>('/uploads/mine');
      setUploads(res.uploads);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    loadUploads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    setLoadingCatalogue(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: '12',
    });
    if (selectedLang !== 'All') params.set('language', selectedLang);
    if (selectedGenre !== 'All') params.set('genre', selectedGenre);
    if (playableOnly) params.set('playableOnly', 'true');
    if (debouncedQuery) params.set('q', debouncedQuery);

    apiRequest<{
      songs: Song[];
      pagination: { totalPages: number; total: number };
    }>(`/songs?${params.toString()}`)
      .then((res) => {
        setSongs(res.songs);
        setTotalPages(res.pagination.totalPages || 1);
        setTotalCount(res.pagination.total || 0);
      })
      .catch(() => {})
      .finally(() => setLoadingCatalogue(false));
  }, [selectedLang, selectedGenre, playableOnly, debouncedQuery, page]);

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recentSearches.filter((r) => r !== clean)].slice(0, 6);
    setRecentSearches(next);
    localStorage.setItem('tt_recent_searches', JSON.stringify(next));
  };

  const handlePlayPreview = (song: Song) => {
    if (!song.audioUrl) {
      showToast('This catalogue slot does not have licensed audio attached yet.', 'info');
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;

    if (previewSong?._id === song._id) {
      if (previewPlaying) {
        audio.pause();
        setPreviewPlaying(false);
      } else {
        audio.play().catch(() => {});
        setPreviewPlaying(true);
      }
      return;
    }

    setPreviewSong(song);
    setPreviewTime(0);
    audio.src = resolveMediaUrl(song.audioUrl);
    audio
      .play()
      .then(() => {
        setPreviewPlaying(true);
        if (user) {
          apiRequest('/users/history', {
            method: 'POST',
            body: JSON.stringify({ songId: song._id, durationSeconds: Math.min(song.duration, 20) }),
          }).catch(() => {});
        }
      })
      .catch(() => {
        showToast('Unable to start audio playback', 'error');
      });
  };

  const handleStartJamWithSong = async (song: Song) => {
    if (!user) {
      navigate('/auth');
      return;
    }
    try {
      const res = await apiRequest<{ room: { roomId: string } }>('/rooms', {
        method: 'POST',
        body: JSON.stringify({
          name: `${user.username}'s ${song.genre} Jam`,
          visibility: 'public',
          initialSongId: song._id,
        }),
      });
      navigate(`/room/${res.room.roomId}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create Jam', 'error');
    }
  };

  const handleDeleteUpload = async () => {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/uploads/${deleteTarget._id}`, { method: 'DELETE' });
      showToast('Upload deleted', 'success');
      setDeleteTarget(null);
      loadUploads();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete upload', 'error');
    }
  };

  return (
    <div className="min-h-dvh bg-bg-main pb-28">
      <audio
        ref={audioRef}
        onTimeUpdate={() => setPreviewTime(audioRef.current?.currentTime || 0)}
        onEnded={() => setPreviewPlaying(false)}
      />

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-bg-main/95 backdrop-blur-md border-b border-white/5 px-4 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-brand-purple flex items-center justify-center shrink-0">
              <Music2 className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-text-secondary truncate">
                {getGreeting()},{' '}
                <span className="text-text-primary font-semibold">
                  {user ? user.username : 'Music Lover'}
                </span>
              </p>
              <h1 className="text-sm font-bold text-text-primary truncate">TuneTogether</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="p-2.5 rounded-xl bg-bg-secondary hover:bg-bg-card text-text-secondary hover:text-text-primary transition relative"
                aria-label="Notifications"
              >
                <Bell className="w-5 h-5" />
                {publicRooms.length > 0 && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-brand-purple" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-bg-secondary border border-white/10 shadow-2xl p-4 z-40">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-text-primary">Live Activity</span>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="text-text-muted hover:text-text-primary"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {publicRooms.length > 0 ? (
                    <div className="space-y-2">
                      {publicRooms.slice(0, 3).map((r) => (
                        <button
                          key={r.roomId}
                          onClick={() => {
                            setNotifOpen(false);
                            navigate(`/join/${r.roomId}`);
                          }}
                          className="w-full text-left rounded-xl bg-bg-card p-2.5 hover:bg-[#2f2f2f] transition"
                        >
                          <p className="text-xs font-semibold text-text-primary truncate">
                            {r.name}
                          </p>
                          <p className="text-[11px] text-text-muted">
                            Hosted by {r.hostName} · {r.participantCount} listening
                          </p>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-text-muted">
                      No active public Jams right now. Start one and invite friends!
                    </p>
                  )}
                </div>
              )}
            </div>

            {user ? (
              <button
                onClick={() => navigate('/profile')}
                className="rounded-full ring-2 ring-transparent hover:ring-brand-purple transition"
                aria-label="Profile"
              >
                <Avatar src={user.avatar} name={user.username} size="sm" />
              </button>
            ) : (
              <button
                onClick={() => navigate('/auth')}
                className="px-3.5 py-2 rounded-xl bg-brand-purple hover:bg-brand-hover text-xs font-semibold text-white transition"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-5 space-y-7">
        {/* Global Search Bar */}
        <div className="relative">
          <div className="flex items-center gap-2 rounded-2xl bg-bg-input px-4 py-3 focus-within:ring-2 focus-within:ring-brand-purple transition">
            <Search className="w-5 h-5 text-text-muted shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim()) {
                  saveRecentSearch(searchQuery);
                  setSearchFocused(false);
                }
              }}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search songs, artists, albums, Telugu, Hindi, English..."
              className="w-full bg-transparent text-sm text-text-primary placeholder:text-text-muted focus:outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="text-text-muted hover:text-text-primary"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {searchFocused && (suggestions.length > 0 || recentSearches.length > 0) && (
            <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-bg-secondary border border-white/10 shadow-2xl p-3 z-30 space-y-2">
              {suggestions.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold text-text-muted px-2 mb-1">Suggestions</p>
                  {suggestions.map((s) => (
                    <button
                      key={s._id}
                      onMouseDown={() => {
                        setSearchQuery(s.title);
                        saveRecentSearch(s.title);
                        setSearchFocused(false);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-bg-card flex items-center justify-between text-xs"
                    >
                      <span className="text-text-primary font-medium truncate">{s.title}</span>
                      <span className="text-text-muted ml-2 shrink-0">
                        {s.artist} · {s.language}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {!searchQuery && recentSearches.length > 0 && (
                <div>
                  <p className="text-[11px] font-semibold text-text-muted px-2 mb-1">
                    Recent Searches
                  </p>
                  <div className="flex flex-wrap gap-1.5 px-2">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        onMouseDown={() => {
                          setSearchQuery(term);
                          setSearchFocused(false);
                        }}
                        className="px-2.5 py-1 rounded-full bg-bg-card text-xs text-text-secondary hover:text-text-primary"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Main Jam Actions */}
        <section className="grid grid-cols-2 gap-3">
          <button
            onClick={() => (user ? navigate('/create') : navigate('/auth', { state: { from: '/create' } }))}
            className="flex items-center gap-3 rounded-2xl bg-brand-purple hover:bg-brand-hover p-4 sm:p-5 text-left transition shadow-lg shadow-brand-purple/20 active:scale-[0.99]"
          >
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <PlusCircle className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-bold text-white truncate">Create Session</p>
              <p className="text-[11px] text-white/80 truncate">Start a live Jam room</p>
            </div>
          </button>

          <button
            onClick={() => navigate('/join')}
            className="flex items-center gap-3 rounded-2xl bg-bg-card hover:bg-[#2e2e2e] p-4 sm:p-5 text-left transition border border-white/5 active:scale-[0.99]"
          >
            <div className="w-10 h-10 rounded-xl bg-brand-purple/20 flex items-center justify-center shrink-0">
              <LogIn className="w-6 h-6 text-brand-light" />
            </div>
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-bold text-text-primary truncate">Join Session</p>
              <p className="text-[11px] text-text-secondary truncate">Enter code or link</p>
            </div>
          </button>
        </section>

        {/* Live Public Jams */}
        {publicRooms.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
                <Radio className="w-4 h-4 text-status-online" />
                Live Public Jams
              </h2>
            </div>
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {publicRooms.map((room) => (
                <button
                  key={room.roomId}
                  onClick={() => navigate(`/join/${room.roomId}`)}
                  className="min-w-[230px] max-w-[250px] rounded-2xl bg-bg-card hover:bg-[#2c2c2c] p-4 text-left border border-white/5 shrink-0 transition"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-bold text-brand-light">{room.roomId}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-status-online font-medium">
                      <Users className="w-3 h-3" /> {room.participantCount}/{room.maxParticipants}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-text-primary truncate">{room.name}</p>
                  <p className="text-xs text-text-secondary truncate mt-0.5">
                    Host: {room.hostName}
                  </p>
                  {room.currentSong && (
                    <p className="text-[11px] text-text-muted truncate mt-2">
                      ♪ {room.currentSong.title}
                    </p>
                  )}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Trending Songs */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-bold text-text-primary flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-brand-light" />
              Trending Songs
            </h2>
          </div>

          {loadingTrending ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {Array.from({ length: 5 }).map((_, idx) => (
                <SongCardSkeleton key={idx} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {trending.slice(0, 10).map((song) => (
                <SongCard
                  key={song._id}
                  song={song}
                  isPlaying={previewSong?._id === song._id && previewPlaying}
                  isFavourite={user?.favourites.includes(song._id)}
                  onPlay={handlePlayPreview}
                  onAddToQueue={setQueuePickerSong}
                  onToggleFavourite={
                    user ? (s) => toggleFavourite(s._id).catch(() => {}) : undefined
                  }
                />
              ))}
            </div>
          )}
        </section>

        {/* Browse Music Library (Languages & Genres) */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-text-primary">
                Music Catalogue
              </h2>
              <p className="text-xs text-text-muted">
                {totalCount} tracks matching filters · 50-slot capacity per language & genre
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-text-secondary cursor-pointer self-start">
              <input
                type="checkbox"
                checked={playableOnly}
                onChange={(e) => {
                  setPlayableOnly(e.target.checked);
                  setPage(1);
                }}
                className="accent-brand-purple"
              />
              Playable audio only
            </label>
          </div>

          {/* Language filter pills */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {LANGUAGES.map((lang) => (
              <button
                key={lang}
                onClick={() => {
                  setSelectedLang(lang);
                  setPage(1);
                }}
                className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  selectedLang === lang
                    ? 'bg-brand-purple text-white'
                    : 'bg-bg-card text-text-secondary hover:text-text-primary'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>

          {/* Genre filter pills */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {GENRES.map((genre) => (
              <button
                key={genre}
                onClick={() => {
                  setSelectedGenre(genre);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition ${
                  selectedGenre === genre
                    ? 'bg-brand-light/20 text-brand-light border border-brand-purple'
                    : 'bg-bg-secondary text-text-secondary hover:text-text-primary'
                }`}
              >
                {genre}
              </button>
            ))}
          </div>

          {loadingCatalogue ? (
            <div className="space-y-2">
              {Array.from({ length: 6 }).map((_, idx) => (
                <ListRowSkeleton key={idx} />
              ))}
            </div>
          ) : songs.length === 0 ? (
            <div className="rounded-2xl bg-bg-secondary p-8 text-center">
              <p className="text-sm font-semibold text-text-primary">No matching tracks found</p>
              <p className="text-xs text-text-muted mt-1">
                Try clearing your search or switching language/genre filters.
              </p>
            </div>
          ) : (
            <>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {songs.map((song) => (
                  <SongCard
                    key={song._id}
                    song={song}
                    compact
                    isPlaying={previewSong?._id === song._id && previewPlaying}
                    isFavourite={user?.favourites.includes(song._id)}
                    onPlay={handlePlayPreview}
                    onAddToQueue={setQueuePickerSong}
                    onToggleFavourite={
                      user ? (s) => toggleFavourite(s._id).catch(() => {}) : undefined
                    }
                  />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="p-2 rounded-xl bg-bg-card disabled:opacity-40 text-text-primary"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs text-text-secondary">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="p-2 rounded-xl bg-bg-card disabled:opacity-40 text-text-primary"
                    aria-label="Next page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* My Uploads Section */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-text-primary">My Uploads</h2>
              <p className="text-xs text-text-muted">
                Share your own original or authorized audio tracks in Jams.
              </p>
            </div>
            <button
              onClick={() => (user ? setUploadModalOpen(true) : navigate('/auth'))}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-purple hover:bg-brand-hover text-xs font-semibold text-white transition"
            >
              <Upload className="w-4 h-4" />
              Upload Song
            </button>
          </div>

          {!user ? (
            <div className="rounded-2xl bg-bg-secondary p-6 text-center border border-white/5">
              <p className="text-sm text-text-secondary">
                Sign in to upload and manage your own music tracks.
              </p>
            </div>
          ) : uploads.length === 0 ? (
            <div className="rounded-2xl bg-bg-secondary p-6 text-center border border-white/5">
              <p className="text-sm font-medium text-text-primary">No uploads yet</p>
              <p className="text-xs text-text-muted mt-1">
                Upload MP3 or WAV audio files that you have rights to share.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {uploads.map((item) => (
                <div
                  key={item._id}
                  className="flex items-center gap-3 rounded-2xl bg-bg-card p-3 border border-white/5"
                >
                  <img
                    src={resolveMediaUrl(item.artworkUrl)}
                    alt={item.title}
                    className="w-12 h-12 rounded-xl object-cover bg-bg-input shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-text-primary truncate">{item.title}</p>
                    <p className="text-xs text-text-secondary truncate">
                      {item.artist} · {item.language} · {item.genre}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.songId && (
                      <>
                        <button
                          onClick={() => handlePlayPreview(item.songId)}
                          className="p-2 rounded-xl bg-brand-purple hover:bg-brand-hover text-white"
                          title="Play upload"
                        >
                          {previewSong?._id === item.songId._id && previewPlaying ? (
                            <Pause className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4 fill-white" />
                          )}
                        </button>
                        <button
                          onClick={() => setQueuePickerSong(item.songId)}
                          className="px-2.5 py-2 rounded-xl bg-bg-input hover:bg-brand-purple text-xs font-medium text-text-primary transition"
                        >
                          Jam
                        </button>
                      </>
                    )}
                    <button
                      onClick={() => setDeleteTarget(item)}
                      className="p-2 rounded-xl bg-bg-input hover:bg-status-error/20 text-text-muted hover:text-status-error transition"
                      title="Delete upload"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Mini Solo Preview Player Bar */}
      {previewSong && (
        <div className="fixed bottom-3 left-3 right-3 max-w-2xl mx-auto z-30 rounded-2xl bg-bg-secondary/95 backdrop-blur-md border border-white/10 p-3 shadow-2xl flex items-center gap-3">
          <img
            src={resolveMediaUrl(previewSong.artworkUrl)}
            alt={previewSong.title}
            className="w-11 h-11 rounded-xl object-cover shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-text-primary truncate">{previewSong.title}</p>
            <p className="text-xs text-text-secondary truncate">
              {previewSong.artist} · {formatTime(previewTime)} / {formatTime(previewSong.duration)}
            </p>
          </div>
          <button
            onClick={() => handleStartJamWithSong(previewSong)}
            className="px-3 py-1.5 rounded-xl bg-bg-card hover:bg-[#333] text-xs font-semibold text-brand-light shrink-0"
          >
            Start Jam
          </button>
          <button
            onClick={() => handlePlayPreview(previewSong)}
            className="w-10 h-10 rounded-full bg-brand-purple hover:bg-brand-hover text-white flex items-center justify-center shrink-0"
            aria-label="Toggle playback"
          >
            {previewPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-white" />}
          </button>
        </div>
      )}

      {/* Quick Jam Picker Modal when user clicks + on a song from Home */}
      {queuePickerSong && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-bg-secondary p-6 border border-white/10 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary">Play in a Jam</h3>
              <button onClick={() => setQueuePickerSong(null)} className="text-text-muted">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-text-secondary">
              Start a new Jam room with <strong className="text-text-primary">{queuePickerSong.title}</strong> playing immediately.
            </p>
            <button
              onClick={() => {
                const s = queuePickerSong;
                setQueuePickerSong(null);
                handleStartJamWithSong(s);
              }}
              className="w-full rounded-xl bg-brand-purple hover:bg-brand-hover py-3 text-sm font-semibold text-white transition"
            >
              Create Jam with This Song
            </button>
          </div>
        </div>
      )}

      <UploadModal
        open={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onSuccess={loadUploads}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Upload"
        description={`Are you sure you want to permanently delete "${deleteTarget?.title}"?`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDeleteUpload}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
