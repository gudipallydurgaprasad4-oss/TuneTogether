import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  MoreVertical,
  Users,
  UserPlus,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  MessageCircle,
  ListMusic,
  Mic,
  MicOff,
  Vote,
  BarChart3,
  Flag,
  Settings,
  Power,
  LogOut,
  Volume2,
  Loader2,
  Music2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, resolveMediaUrl } from '../services/api';
import { getSocket } from '../services/socket';
import {
  ActiveVote,
  ChatMessage,
  FloatingReaction,
  QueueItem,
  RoomParticipant,
  RoomSnapshot,
  Song,
} from '../types';
import { Avatar } from '../components/Avatar';
import { BottomSheet } from '../components/BottomSheet';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { InviteModal } from '../components/room/InviteModal';
import { ChatPanel } from '../components/room/ChatPanel';
import { QueuePanel } from '../components/room/QueuePanel';
import { VoicePanel } from '../components/room/VoicePanel';
import { ParticipantsPanel } from '../components/room/ParticipantsPanel';
import { StatsModal } from '../components/room/StatsModal';
import { useVoiceChat } from '../hooks/useVoiceChat';
import { formatTime } from '../utils/format';

type SheetSection = 'chat' | 'queue' | 'voice' | 'participants';

const REACTION_EMOJIS = ['❤️', '🔥', '😂', '😍', '👏', '🎶'];

export function RoomPlayerPage() {
  const { roomId = '' } = useParams();
  const normalizedRoomId = roomId.toUpperCase();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, toggleFavourite } = useAuth();
  const { showToast } = useToast();

  const roomPassword = (location.state as { roomPassword?: string } | null)?.roomPassword;

  const [connecting, setConnecting] = useState(true);
  const [joinError, setJoinError] = useState('');
  const [roomName, setRoomName] = useState('Jam Room');
  const [roomDesc, setRoomDesc] = useState('');
  const [hostId, setHostId] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [maxParticipants, setMaxParticipants] = useState(20);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackTime, setPlaybackTime] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<'off' | 'all' | 'one'>('off');
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [activeVote, setActiveVote] = useState<ActiveVote | null>(null);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);

  const [activeSheet, setActiveSheet] = useState<SheetSection | null>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [needsAudioUnlock, setNeedsAudioUnlock] = useState(false);

  // Settings modal state
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editVis, setEditVis] = useState<'public' | 'private'>('public');
  const [editMax, setEditMax] = useState(20);

  // Report modal state
  const [reportReason, setReportReason] = useState('Copyright concern');
  const [reportDetails, setReportDetails] = useState('');

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const socketRef = useRef(getSocket());
  const serverClockOffsetRef = useRef(0);
  const currentSongIdRef = useRef<string | null>(null);
  const isSeekingRef = useRef(false);
  const activeSheetRef = useRef<SheetSection | null>(null);
  const lastTargetPosRef = useRef(0);
  const isPlayingRef = useRef(false);

  useEffect(() => {
    activeSheetRef.current = activeSheet;
    if (activeSheet === 'chat') setUnreadChatCount(0);
  }, [activeSheet]);

  const voice = useVoiceChat({
    socket: socketRef.current,
    roomId: normalizedRoomId,
    currentUserId: user?.id,
    onError: (msg) => showToast(msg, 'error'),
  });

  const applyAuthoritativeSync = useCallback(
    async (payload: {
      currentSong: Song | null;
      playbackPosition: number;
      isPlaying: boolean;
      shuffle: boolean;
      repeat: 'off' | 'all' | 'one';
      serverTimestamp: number;
    }, forceSeek = false) => {
      if (payload.serverTimestamp) {
        serverClockOffsetRef.current = payload.serverTimestamp - Date.now();
      }

      setCurrentSong(payload.currentSong);
      setIsPlaying(payload.isPlaying);
      isPlayingRef.current = payload.isPlaying;
      setShuffle(Boolean(payload.shuffle));
      setRepeat(payload.repeat || 'off');

      const song = payload.currentSong;
      const audio = audioRef.current;
      if (!audio) return;

      if (!song || !song.audioUrl) {
        audio.pause();
        currentSongIdRef.current = null;
        setPlaybackTime(0);
        return;
      }

      const elapsed = payload.isPlaying
        ? Math.max(0, (Date.now() + serverClockOffsetRef.current - payload.serverTimestamp) / 1000)
        : 0;
      const targetPos = Math.min(song.duration || 3600, payload.playbackPosition + elapsed);
      lastTargetPosRef.current = targetPos;

      const songChanged = currentSongIdRef.current !== song._id;
      if (songChanged) {
        currentSongIdRef.current = song._id;
        audio.src = resolveMediaUrl(song.audioUrl);
        audio.load();
        audio.currentTime = targetPos;
        setPlaybackTime(targetPos);
      } else if (!isSeekingRef.current) {
        // Drift correction: only jump if playback drifts beyond 1.2s from server clock
        const drift = Math.abs(audio.currentTime - targetPos);
        if (forceSeek || drift > 1.2) {
          audio.currentTime = targetPos;
          setPlaybackTime(targetPos);
        }
      }

      if (payload.isPlaying) {
        try {
          await audio.play();
          setNeedsAudioUnlock(false);
          socketRef.current.emit('room:listening', { isListening: true });
        } catch {
          // Browser blocked autoplay before user interaction
          setNeedsAudioUnlock(true);
        }
      } else {
        audio.pause();
        setNeedsAudioUnlock(false);
      }
    },
    []
  );

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket.connected) {
      socket.connect();
    }

    const joinRoom = () => {
      socket.emit(
        'room:join',
        { roomId: normalizedRoomId, password: roomPassword },
        (ack: { ok?: boolean; error?: string }) => {
          setConnecting(false);
          if (ack?.error) {
            setJoinError(ack.error);
          }
        }
      );
    };

    const handleRoomState = (snap: RoomSnapshot) => {
      setRoomName(snap.name);
      setRoomDesc(snap.description);
      setHostId(snap.hostId);
      setVisibility(snap.visibility);
      setMaxParticipants(snap.maxParticipants);
      setEditName(snap.name);
      setEditDesc(snap.description);
      setEditVis(snap.visibility);
      setEditMax(snap.maxParticipants);

      setParticipants(snap.participants);
      setQueue(snap.queue);
      setMessages(snap.messages);
      setActiveVote(snap.activeVote);

      applyAuthoritativeSync(
        {
          currentSong: snap.currentSong,
          playbackPosition: snap.playbackPosition,
          isPlaying: snap.isPlaying,
          shuffle: snap.shuffle,
          repeat: snap.repeat,
          serverTimestamp: snap.serverTimestamp,
        },
        true
      );
    };

    const handleSync = (payload: {
      currentSong: Song | null;
      playbackPosition: number;
      isPlaying: boolean;
      shuffle: boolean;
      repeat: 'off' | 'all' | 'one';
      serverTimestamp: number;
    }) => {
      applyAuthoritativeSync(payload, false);
    };

    const handleParticipants = (payload: { participants: RoomParticipant[] }) => {
      setParticipants(payload.participants);
    };

    const handleQueueUpdate = (payload: { queue: QueueItem[] }) => {
      setQueue(payload.queue);
    };

    const handleChatMessage = (msg: ChatMessage) => {
      setMessages((prev) => [...prev, msg]);
      if (activeSheetRef.current !== 'chat' && msg.senderId !== user?.id) {
        setUnreadChatCount((c) => c + 1);
      }
    };

    const handleTyping = (payload: { userId: string; username: string; isTyping: boolean }) => {
      if (payload.userId === user?.id) return;
      setTypingUsers((prev) => {
        if (payload.isTyping) {
          return prev.includes(payload.username) ? prev : [...prev, payload.username];
        }
        return prev.filter((u) => u !== payload.username);
      });
    };

    const handleReaction = (reaction: FloatingReaction) => {
      const enriched = {
        ...reaction,
        leftPercent: 15 + Math.floor(Math.random() * 70),
      };
      setReactions((prev) => [...prev.slice(-16), enriched]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== enriched.id));
      }, 2200);
    };

    const handleVoteUpdate = (vote: ActiveVote) => {
      setActiveVote(vote);
    };

    const handleVoteResult = (result: ActiveVote) => {
      if (result.message) {
        showToast(result.message, result.outcome === 'passed' ? 'success' : 'info');
      }
      setActiveVote(null);
    };

    const handleNotification = (notif: { message: string }) => {
      showToast(notif.message, 'info');
    };

    const handleSpeakingUpdate = (payload: { userId: string; isSpeaking: boolean }) => {
      setParticipants((prev) =>
        prev.map((p) =>
          p.userId === payload.userId ? { ...p, isSpeaking: payload.isSpeaking } : p
        )
      );
    };

    const handleKicked = (payload: { reason?: string }) => {
      showToast(payload?.reason || 'Removed from Jam room', 'error');
      navigate('/home', { replace: true });
    };

    const handleEnded = (payload: { reason?: string }) => {
      showToast(payload?.reason || 'Jam session ended', 'info');
      navigate('/home', { replace: true });
    };

    socket.on('connect', joinRoom);
    socket.on('room:state', handleRoomState);
    socket.on('player:sync', handleSync);
    socket.on('room:participants', handleParticipants);
    socket.on('queue:update', handleQueueUpdate);
    socket.on('chat:message', handleChatMessage);
    socket.on('chat:typing', handleTyping);
    socket.on('reaction:new', handleReaction);
    socket.on('vote:update', handleVoteUpdate);
    socket.on('vote:result', handleVoteResult);
    socket.on('room:notification', handleNotification);
    socket.on('voice:speaking-update', handleSpeakingUpdate);
    socket.on('room:kicked', handleKicked);
    socket.on('room:ended', handleEnded);

    if (socket.connected) {
      joinRoom();
    }

    return () => {
      socket.emit('room:leave');
      socket.off('connect', joinRoom);
      socket.off('room:state', handleRoomState);
      socket.off('player:sync', handleSync);
      socket.off('room:participants', handleParticipants);
      socket.off('queue:update', handleQueueUpdate);
      socket.off('chat:message', handleChatMessage);
      socket.off('chat:typing', handleTyping);
      socket.off('reaction:new', handleReaction);
      socket.off('vote:update', handleVoteUpdate);
      socket.off('vote:result', handleVoteResult);
      socket.off('room:notification', handleNotification);
      socket.off('voice:speaking-update', handleSpeakingUpdate);
      socket.off('room:kicked', handleKicked);
      socket.off('room:ended', handleEnded);
    };
  }, [applyAuthoritativeSync, navigate, normalizedRoomId, roomPassword, showToast, user?.id]);

  const handleUnlockAudio = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = lastTargetPosRef.current;
    try {
      await audio.play();
      setNeedsAudioUnlock(false);
      socketRef.current.emit('room:listening', { isListening: true });
      socketRef.current.emit('player:request-sync');
    } catch {
      showToast('Tap play again to enable audio', 'error');
    }
  };

  const handleTogglePlayPause = () => {
    if (!currentSong) return;
    if (isPlaying) {
      socketRef.current.emit('player:pause', {
        position: audioRef.current?.currentTime || playbackTime,
      });
    } else {
      socketRef.current.emit('player:play', {
        songId: currentSong._id,
        position: audioRef.current?.currentTime || playbackTime,
      });
    }
  };

  const handleSeekCommit = (val: number) => {
    isSeekingRef.current = false;
    setPlaybackTime(val);
    if (audioRef.current) audioRef.current.currentTime = val;
    socketRef.current.emit('player:seek', { position: val });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{
        room: { name: string; description: string; visibility: 'public' | 'private'; maxParticipants: number };
      }>(`/rooms/${normalizedRoomId}/settings`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          description: editDesc,
          visibility: editVis,
          maxParticipants: editMax,
        }),
      });
      setRoomName(res.room.name);
      setRoomDesc(res.room.description);
      setVisibility(res.room.visibility);
      setMaxParticipants(res.room.maxParticipants);
      setSettingsOpen(false);
      showToast('Room settings updated', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update settings', 'error');
    }
  };

  const handleEndSession = async () => {
    try {
      await apiRequest(`/rooms/${normalizedRoomId}/end`, { method: 'POST' });
      setEndConfirmOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to end session', 'error');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/rooms/${normalizedRoomId}/report`, {
        method: 'POST',
        body: JSON.stringify({
          targetType: currentSong ? 'song' : 'room',
          targetId: currentSong?._id || normalizedRoomId,
          reason: reportReason,
          details: reportDetails,
        }),
      });
      setReportOpen(false);
      setReportDetails('');
      showToast('Report submitted for admin review', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit report', 'error');
    }
  };

  const isHost = Boolean(user?.id && hostId && user.id === hostId);
  const onlineParticipants = participants.filter((p) => p.isOnline);
  const visibleAvatars = onlineParticipants.slice(0, 5);
  const extraCount = Math.max(0, onlineParticipants.length - 5);
  const duration = currentSong?.duration || 1;
  const progressPct = Math.min(100, Math.max(0, (playbackTime / duration) * 100));
  const isFav = Boolean(currentSong && user?.favourites.includes(currentSong._id));

  if (connecting) {
    return (
      <div className="min-h-dvh bg-bg-main flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-brand-purple" />
        <p className="text-sm text-text-secondary">Joining Jam {normalizedRoomId}...</p>
      </div>
    );
  }

  if (joinError) {
    return (
      <div className="min-h-dvh bg-bg-main flex items-center justify-center px-4">
        <div className="max-w-sm w-full rounded-3xl bg-bg-secondary p-6 text-center space-y-4 border border-white/10">
          <h2 className="text-lg font-bold text-text-primary">Unable to Join Jam</h2>
          <p className="text-sm text-red-300">{joinError}</p>
          <div className="flex gap-3">
            <button
              onClick={() => navigate('/home')}
              className="flex-1 py-3 rounded-xl bg-bg-card text-sm font-semibold text-text-primary"
            >
              Home
            </button>
            <button
              onClick={() => navigate(`/join/${normalizedRoomId}`)}
              className="flex-1 py-3 rounded-xl bg-brand-purple text-sm font-semibold text-white"
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-bg-main flex flex-col max-w-2xl mx-auto relative overflow-hidden">
      <audio
        ref={audioRef}
        onTimeUpdate={() => {
          if (!isSeekingRef.current && audioRef.current) {
            setPlaybackTime(audioRef.current.currentTime);
          }
        }}
        onEnded={() => {
          if (currentSong) {
            socketRef.current.emit('player:ended', { songId: currentSong._id });
          }
        }}
      />

      {/* Top Navigation */}
      <header className="flex items-center justify-between px-4 pt-4 pb-2 relative z-20">
        <button
          onClick={() => navigate('/home')}
          className="p-2.5 rounded-xl bg-bg-secondary hover:bg-bg-card text-text-primary transition"
          aria-label="Back to Home"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="text-center min-w-0 px-3 flex-1">
          <p className="text-sm sm:text-base font-bold text-text-primary truncate">{roomName}</p>
          <div className="flex items-center justify-center gap-1.5 text-[11px] text-text-secondary">
            <span className="w-2 h-2 rounded-full bg-status-online animate-pulse" />
            <span>{isPlaying ? 'Synced Live' : 'Paused'} · {normalizedRoomId}</span>
          </div>
        </div>

        <div className="relative">
          <button
            onClick={() => setMenuOpen((m) => !m)}
            className="p-2.5 rounded-xl bg-bg-secondary hover:bg-bg-card text-text-primary transition"
            aria-label="Room menu"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-bg-secondary border border-white/10 shadow-2xl p-1.5 z-40 text-xs font-medium">
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setStatsOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-bg-card text-text-primary text-left"
              >
                <BarChart3 className="w-4 h-4 text-brand-light" /> Listening Stats
              </button>
              {isHost && (
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    setSettingsOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-bg-card text-text-primary text-left"
                >
                  <Settings className="w-4 h-4 text-brand-light" /> Room Settings
                </button>
              )}
              <button
                onClick={() => {
                  setMenuOpen(false);
                  setReportOpen(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-bg-card text-text-secondary text-left"
              >
                <Flag className="w-4 h-4 text-status-warning" /> Report Content
              </button>
              {isHost ? (
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    setEndConfirmOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-status-error/20 text-red-300 text-left"
                >
                  <Power className="w-4 h-4" /> End Session
                </button>
              ) : (
                <button
                  onClick={() => navigate('/home')}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-bg-card text-text-secondary text-left"
                >
                  <LogOut className="w-4 h-4" /> Leave Jam
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Participants Preview Strip */}
      <div className="px-4 py-2 flex items-center justify-between gap-2">
        <button
          onClick={() => setActiveSheet('participants')}
          className="flex items-center gap-2.5 rounded-2xl bg-bg-secondary px-3 py-2 hover:bg-bg-card transition min-w-0"
        >
          <div className="flex items-center -space-x-2">
            {visibleAvatars.map((p) => (
              <Avatar
                key={p.userId}
                src={p.avatar}
                name={p.username}
                size="xs"
                speaking={p.isSpeaking && !p.isMuted}
                className="ring-2 ring-bg-secondary"
              />
            ))}
            {extraCount > 0 && (
              <span className="w-7 h-7 rounded-full bg-brand-purple text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-bg-secondary">
                +{extraCount}
              </span>
            )}
          </div>
          <span className="text-xs font-medium text-text-secondary truncate flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-brand-light shrink-0" />
            Listening Now ({onlineParticipants.length})
          </span>
        </button>

        <button
          onClick={() => setInviteOpen(true)}
          className="px-3.5 py-2 rounded-2xl bg-brand-purple/20 hover:bg-brand-purple/30 text-xs font-semibold text-brand-light flex items-center gap-1.5 shrink-0 transition"
        >
          <UserPlus className="w-4 h-4" />
          Invite
        </button>
      </div>

      {/* Main Player Centerpiece */}
      <main className="flex-1 flex flex-col justify-between px-5 py-3 relative">
        {/* Floating Reactions Overlay */}
        <div className="pointer-events-none absolute inset-x-0 top-8 bottom-32 overflow-hidden z-20">
          {reactions.map((r) => (
            <div
              key={r.id}
              style={{ left: `${r.leftPercent || 50}%` }}
              className="absolute bottom-0 animate-floatUp flex flex-col items-center"
            >
              <span className="text-2xl drop-shadow-lg">{r.emoji}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-black/60 text-white/90 whitespace-nowrap">
                {r.username}
              </span>
            </div>
          ))}
        </div>

        {/* Autoplay interaction banner */}
        {needsAudioUnlock && (
          <button
            onClick={handleUnlockAudio}
            className="mb-2 w-full rounded-2xl bg-brand-purple hover:bg-brand-hover px-4 py-3 text-sm font-bold text-white shadow-xl flex items-center justify-center gap-2 animate-pulse z-20"
          >
            <Volume2 className="w-5 h-5" />
            Join and Start Listening
          </button>
        )}

        {/* Active Group Vote Banner */}
        {activeVote && (
          <div className="mb-3 rounded-2xl bg-bg-secondary p-3.5 border border-brand-purple/40 shadow-lg space-y-2 z-20">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-text-primary truncate">
                  {activeVote.type === 'remove' ? 'Remove from queue?' : 'Skip this song?'}{' '}
                  <span className="text-brand-light">{activeVote.songTitle}</span>
                </p>
                <p className="text-[11px] text-text-muted">
                  Started by {activeVote.initiatedByName} · {activeVote.yesCount} / {activeVote.threshold} needed ({activeVote.eligibleCount} online)
                </p>
              </div>
              {user &&
                !activeVote.yesVoters.includes(user.id) &&
                !activeVote.noVoters.includes(user.id) && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() =>
                        socketRef.current.emit('vote:cast', {
                          voteId: activeVote.id,
                          choice: 'yes',
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-status-online text-black text-xs font-bold"
                    >
                      Yes
                    </button>
                    <button
                      onClick={() =>
                        socketRef.current.emit('vote:cast', {
                          voteId: activeVote.id,
                          choice: 'no',
                        })
                      }
                      className="px-3 py-1.5 rounded-xl bg-bg-card text-text-secondary text-xs font-semibold"
                    >
                      No
                    </button>
                  </div>
                )}
            </div>
            <div className="h-1.5 rounded-full bg-bg-input overflow-hidden">
              <div
                className="h-full bg-brand-purple transition-all"
                style={{
                  width: `${Math.min(100, (activeVote.yesCount / activeVote.threshold) * 100)}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Album Artwork */}
        <div className="flex-1 flex flex-col items-center justify-center py-2">
          <div className="w-56 h-56 sm:w-68 sm:h-68 max-w-[68vw] aspect-square rounded-3xl bg-bg-card shadow-2xl overflow-hidden border border-white/10 flex items-center justify-center relative">
            {currentSong?.artworkUrl ? (
              <img
                src={resolveMediaUrl(currentSong.artworkUrl)}
                alt={currentSong.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <Music2 className="w-16 h-16 text-brand-light" />
            )}
          </div>

          {/* Song Metadata + Fav & Vote Skip */}
          <div className="w-full mt-5 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg sm:text-xl font-bold text-text-primary truncate">
                {currentSong?.title || 'No song selected'}
              </h2>
              <p className="text-xs sm:text-sm text-text-secondary truncate mt-0.5">
                {currentSong
                  ? `${currentSong.artist} · ${currentSong.language} · ${currentSong.genre}`
                  : 'Open Queue to add a song to this Jam'}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {currentSong && (
                <>
                  <button
                    onClick={() =>
                      socketRef.current.emit('vote:create', { type: 'skip' }, (ack: { error?: string }) => {
                        if (ack?.error) showToast(ack.error, 'info');
                      })
                    }
                    className="p-2.5 rounded-xl bg-bg-secondary hover:bg-bg-card text-brand-light transition"
                    title="Vote to skip song"
                  >
                    <Vote className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => toggleFavourite(currentSong._id).catch(() => {})}
                    className="p-2.5 rounded-xl bg-bg-secondary hover:bg-bg-card transition"
                    aria-label="Favourite song"
                  >
                    <Heart
                      className={`w-5 h-5 ${
                        isFav ? 'fill-brand-purple text-brand-purple' : 'text-text-secondary'
                      }`}
                    />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Emoji Reactions Strip */}
        <div className="flex items-center justify-center gap-2 py-2">
          {REACTION_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              onClick={() => socketRef.current.emit('reaction:new', { emoji })}
              className="w-10 h-10 rounded-full bg-bg-secondary hover:bg-bg-card active:scale-125 text-lg flex items-center justify-center transition"
              aria-label={`React ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>

        {/* Seek Progress Bar */}
        <div className="space-y-1.5 pt-1">
          <input
            type="range"
            min={0}
            max={duration}
            step={0.5}
            value={Math.min(playbackTime, duration)}
            onMouseDown={() => {
              isSeekingRef.current = true;
            }}
            onTouchStart={() => {
              isSeekingRef.current = true;
            }}
            onChange={(e) => setPlaybackTime(Number(e.target.value))}
            onMouseUp={(e) => handleSeekCommit(Number((e.target as HTMLInputElement).value))}
            onTouchEnd={(e) => handleSeekCommit(Number((e.target as HTMLInputElement).value))}
            style={{
              background: `linear-gradient(to right, #7C3AED ${progressPct}%, #2A2A2A ${progressPct}%)`,
            }}
            className="w-full tt-slider rounded-full h-1.5"
          />
          <div className="flex justify-between text-[11px] text-text-muted">
            <span>{formatTime(playbackTime)}</span>
            <span>{formatTime(currentSong?.duration || 0)}</span>
          </div>
        </div>

        {/* Primary Playback Controls */}
        <div className="flex items-center justify-between py-2">
          <button
            onClick={() => socketRef.current.emit('player:toggle-shuffle')}
            className={`p-2.5 rounded-xl transition ${
              shuffle ? 'text-brand-light bg-brand-purple/20' : 'text-text-muted hover:text-text-primary'
            }`}
            aria-label="Toggle shuffle"
          >
            <Shuffle className="w-5 h-5" />
          </button>

          <button
            onClick={() => socketRef.current.emit('player:previous')}
            className="p-3 rounded-2xl text-text-primary hover:bg-bg-secondary transition"
            aria-label="Previous song"
          >
            <SkipBack className="w-6 h-6 fill-white" />
          </button>

          <button
            onClick={handleTogglePlayPause}
            disabled={!currentSong}
            className="w-16 h-16 rounded-full bg-brand-purple hover:bg-brand-hover disabled:opacity-40 text-white flex items-center justify-center shadow-xl shadow-brand-purple/30 transition active:scale-95"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? (
              <Pause className="w-7 h-7 fill-white" />
            ) : (
              <Play className="w-7 h-7 fill-white ml-1" />
            )}
          </button>

          <button
            onClick={() => socketRef.current.emit('player:next')}
            className="p-3 rounded-2xl text-text-primary hover:bg-bg-secondary transition"
            aria-label="Next song"
          >
            <SkipForward className="w-6 h-6 fill-white" />
          </button>

          <button
            onClick={() => socketRef.current.emit('player:cycle-repeat')}
            className={`p-2.5 rounded-xl transition ${
              repeat !== 'off'
                ? 'text-brand-light bg-brand-purple/20'
                : 'text-text-muted hover:text-text-primary'
            }`}
            aria-label="Cycle repeat mode"
          >
            {repeat === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
          </button>
        </div>

        {/* 4 Social Interaction Bottom Triggers */}
        <div className="grid grid-cols-4 gap-2 pt-2 pb-2">
          <button
            onClick={() => setActiveSheet('chat')}
            className="relative flex flex-col items-center gap-1 rounded-2xl bg-bg-secondary hover:bg-bg-card py-2.5 text-text-secondary hover:text-text-primary transition"
          >
            <MessageCircle className="w-5 h-5 text-brand-light" />
            <span className="text-[11px] font-semibold">Chat</span>
            {unreadChatCount > 0 && (
              <span className="absolute top-1.5 right-3 px-1.5 rounded-full bg-brand-purple text-[10px] font-bold text-white">
                {unreadChatCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveSheet('queue')}
            className="flex flex-col items-center gap-1 rounded-2xl bg-bg-secondary hover:bg-bg-card py-2.5 text-text-secondary hover:text-text-primary transition"
          >
            <ListMusic className="w-5 h-5 text-brand-light" />
            <span className="text-[11px] font-semibold">Queue ({queue.length})</span>
          </button>

          <button
            onClick={() => setActiveSheet('voice')}
            className={`flex flex-col items-center gap-1 rounded-2xl py-2.5 transition ${
              voice.joined
                ? 'bg-brand-purple/25 text-white border border-brand-purple/50'
                : 'bg-bg-secondary hover:bg-bg-card text-text-secondary hover:text-text-primary'
            }`}
          >
            {voice.joined && voice.isMuted ? (
              <MicOff className="w-5 h-5 text-status-error" />
            ) : (
              <Mic className={`w-5 h-5 ${voice.joined ? 'text-status-online' : 'text-brand-light'}`} />
            )}
            <span className="text-[11px] font-semibold">Voice</span>
          </button>

          <button
            onClick={() => setActiveSheet('participants')}
            className="flex flex-col items-center gap-1 rounded-2xl bg-bg-secondary hover:bg-bg-card py-2.5 text-text-secondary hover:text-text-primary transition"
          >
            <Users className="w-5 h-5 text-brand-light" />
            <span className="text-[11px] font-semibold">People ({onlineParticipants.length})</span>
          </button>
        </div>
      </main>

      {/* Unified Expandable Bottom Sheet */}
      <BottomSheet
        open={activeSheet !== null}
        onClose={() => setActiveSheet(null)}
        title={
          activeSheet === 'chat'
            ? 'Live Chat'
            : activeSheet === 'queue'
            ? 'Shared Queue'
            : activeSheet === 'voice'
            ? 'Voice Chat'
            : 'Participants'
        }
        subtitle={`${roomName} · ${onlineParticipants.length} listening`}
        activeTab={activeSheet || 'chat'}
        onTabChange={(id) => setActiveSheet(id as SheetSection)}
        tabs={[
          { id: 'chat', label: 'Chat', badge: unreadChatCount },
          { id: 'queue', label: 'Queue', badge: queue.length },
          { id: 'voice', label: 'Voice' },
          { id: 'participants', label: 'Participants', badge: onlineParticipants.length },
        ]}
      >
        {activeSheet === 'chat' && (
          <ChatPanel
            messages={messages}
            currentUserId={user?.id}
            typingUsers={typingUsers}
            onSendMessage={(msg) =>
              socketRef.current.emit('chat:message', { message: msg }, (ack: { error?: string }) => {
                if (ack?.error) showToast(ack.error, 'error');
              })
            }
            onTyping={(isTyping) => socketRef.current.emit('chat:typing', { isTyping })}
          />
        )}

        {activeSheet === 'queue' && (
          <QueuePanel
            currentSong={currentSong}
            queue={queue}
            currentUserId={user?.id}
            isHost={isHost}
            onAddSong={(songId) =>
              socketRef.current.emit('queue:add', { songId }, (ack: { error?: string }) => {
                if (ack?.error) showToast(ack.error, 'error');
                else showToast('Added to shared queue', 'success');
              })
            }
            onRemoveItem={(queueItemId) =>
              socketRef.current.emit('queue:remove', { queueItemId }, (ack: { error?: string }) => {
                if (ack?.error) showToast(ack.error, 'error');
              })
            }
            onReorder={(fromIndex, toIndex) =>
              socketRef.current.emit('queue:reorder', { fromIndex, toIndex })
            }
            onVoteRemove={(targetQueueItemId) =>
              socketRef.current.emit(
                'vote:create',
                { type: 'remove', targetQueueItemId },
                (ack: { error?: string }) => {
                  if (ack?.error) showToast(ack.error, 'info');
                }
              )
            }
          />
        )}

        {activeSheet === 'voice' && (
          <VoicePanel
            participants={participants}
            currentUserId={user?.id}
            joined={voice.joined}
            isMuted={voice.isMuted}
            speakerMuted={voice.speakerMuted}
            hasTurn={voice.hasTurn}
            connectedPeersCount={voice.connectedPeers.length}
            onJoinVoice={voice.joinVoice}
            onLeaveVoice={voice.leaveVoice}
            onToggleMute={voice.toggleMute}
            onToggleSpeaker={voice.toggleSpeaker}
          />
        )}

        {activeSheet === 'participants' && (
          <ParticipantsPanel
            participants={participants}
            hostId={hostId}
            currentUserId={user?.id}
            isHost={isHost}
            onKickParticipant={(targetUserId) =>
              socketRef.current.emit('room:kick', { targetUserId }, (ack: { error?: string }) => {
                if (ack?.error) showToast(ack.error, 'error');
                else showToast('Participant removed', 'info');
              })
            }
            onOpenSettings={() => {
              setActiveSheet(null);
              setSettingsOpen(true);
            }}
            onEndSession={() => {
              setActiveSheet(null);
              setEndConfirmOpen(true);
            }}
          />
        )}
      </BottomSheet>

      <InviteModal
        open={inviteOpen}
        roomId={normalizedRoomId}
        roomName={roomName}
        onClose={() => setInviteOpen(false)}
        onShared={(method) => socketRef.current.emit('room:invite', { method })}
      />

      <StatsModal open={statsOpen} roomId={normalizedRoomId} onClose={() => setStatsOpen(false)} />

      <ConfirmDialog
        open={endConfirmOpen}
        title="End Jam Session?"
        description="This will disconnect all listeners and close the room."
        confirmLabel="End Session"
        danger
        onConfirm={handleEndSession}
        onCancel={() => setEndConfirmOpen(false)}
      />

      {/* Room Settings Modal (Host only) */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleSaveSettings}
            className="w-full max-w-md rounded-3xl bg-bg-secondary p-6 border border-white/10 space-y-4"
          >
            <h3 className="text-lg font-bold text-text-primary">Room Settings</h3>
            <div>
              <label className="block text-xs text-text-secondary mb-1">Room Name</label>
              <input
                type="text"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-xl bg-bg-input px-3.5 py-2.5 text-sm text-text-primary"
              />
            </div>
            <div>
              <label className="block text-xs text-text-secondary mb-1">Description</label>
              <input
                type="text"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full rounded-xl bg-bg-input px-3.5 py-2.5 text-sm text-text-primary"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-text-secondary mb-1">Visibility</label>
                <select
                  value={editVis}
                  onChange={(e) => setEditVis(e.target.value as 'public' | 'private')}
                  className="w-full rounded-xl bg-bg-input px-3.5 py-2.5 text-sm text-text-primary"
                >
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-text-secondary mb-1">Max Listeners</label>
                <input
                  type="number"
                  min={2}
                  max={100}
                  value={editMax}
                  onChange={(e) => setEditMax(Number(e.target.value))}
                  className="w-full rounded-xl bg-bg-input px-3.5 py-2.5 text-sm text-text-primary"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-bg-card text-xs font-semibold text-text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-brand-purple text-xs font-semibold text-white"
              >
                Save Settings
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Report Content Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md rounded-3xl bg-bg-secondary p-6 border border-white/10 space-y-4"
          >
            <h3 className="text-lg font-bold text-text-primary">Report Content</h3>
            <div>
              <label className="block text-xs text-text-secondary mb-1">Reason</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full rounded-xl bg-bg-input px-3.5 py-2.5 text-sm text-text-primary"
              >
                <option value="Copyright concern">Copyright / Unauthorized Audio</option>
                <option value="Inappropriate content">Inappropriate Content</option>
                <option value="Spam or abuse">Spam or Abuse</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-text-secondary mb-1">Details</label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Describe the issue..."
                className="w-full rounded-xl bg-bg-input px-3.5 py-2.5 text-sm text-text-primary resize-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-bg-card text-xs font-semibold text-text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-status-error text-xs font-semibold text-white"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
