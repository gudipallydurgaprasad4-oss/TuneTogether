import { Mic, MicOff, PhoneCall, PhoneOff, Volume2, VolumeX, Info } from 'lucide-react';
import { RoomParticipant } from '../../types';
import { Avatar } from '../Avatar';

interface VoicePanelProps {
  participants: RoomParticipant[];
  currentUserId?: string;
  joined: boolean;
  isMuted: boolean;
  speakerMuted: boolean;
  hasTurn: boolean;
  connectedPeersCount: number;
  onJoinVoice: () => void;
  onLeaveVoice: () => void;
  onToggleMute: () => void;
  onToggleSpeaker: () => void;
}

export function VoicePanel({
  participants,
  currentUserId,
  joined,
  isMuted,
  speakerMuted,
  hasTurn,
  connectedPeersCount,
  onJoinVoice,
  onLeaveVoice,
  onToggleMute,
  onToggleSpeaker,
}: VoicePanelProps) {
  const voiceParticipants = participants.filter((p) => p.isOnline && p.isInVoice);

  return (
    <div className="flex-1 min-h-0 flex flex-col space-y-4 overflow-y-auto pr-1">
      {/* Voice Controls Card */}
      <div className="rounded-2xl bg-bg-card p-4 border border-white/5 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-bold text-text-primary">
              {joined ? 'Connected to Voice Chat' : 'Live Voice Channel'}
            </p>
            <p className="text-xs text-text-secondary mt-0.5">
              {joined
                ? `${connectedPeersCount} WebRTC peer link(s) active`
                : 'Talk with friends while listening together'}
            </p>
          </div>
          {joined ? (
            <button
              onClick={onLeaveVoice}
              className="px-4 py-2 rounded-xl bg-status-error hover:bg-red-600 text-xs font-semibold text-white flex items-center gap-1.5 transition"
            >
              <PhoneOff className="w-4 h-4" /> Leave
            </button>
          ) : (
            <button
              onClick={onJoinVoice}
              className="px-4 py-2 rounded-xl bg-brand-purple hover:bg-brand-hover text-xs font-semibold text-white flex items-center gap-1.5 transition"
            >
              <PhoneCall className="w-4 h-4" /> Join Voice
            </button>
          )}
        </div>

        {joined && (
          <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/5">
            <button
              onClick={onToggleMute}
              className={`py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition ${
                isMuted
                  ? 'bg-status-error/20 text-red-300 border border-status-error/30'
                  : 'bg-bg-input text-text-primary hover:bg-[#353535]'
              }`}
            >
              {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-status-online" />}
              {isMuted ? 'Mic Muted' : 'Mic Live'}
            </button>

            <button
              onClick={onToggleSpeaker}
              className={`py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition ${
                speakerMuted
                  ? 'bg-status-warning/20 text-amber-300 border border-status-warning/30'
                  : 'bg-bg-input text-text-primary hover:bg-[#353535]'
              }`}
            >
              {speakerMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-brand-light" />}
              {speakerMuted ? 'Speaker Off' : 'Speaker On'}
            </button>
          </div>
        )}
      </div>

      {/* Connected Voice Participants */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-text-muted uppercase tracking-wider">
          In Voice ({voiceParticipants.length})
        </p>
        {voiceParticipants.length === 0 ? (
          <div className="rounded-2xl bg-bg-card p-5 text-center text-xs text-text-muted">
            Nobody is in the voice channel yet. Tap "Join Voice" to start talking.
          </div>
        ) : (
          voiceParticipants.map((p) => (
            <div
              key={p.userId}
              className="flex items-center justify-between rounded-2xl bg-bg-card p-3 border border-white/5"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  src={p.avatar}
                  name={p.username}
                  size="sm"
                  online={p.isOnline}
                  speaking={p.isSpeaking && !p.isMuted}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-text-primary truncate">
                    {p.username} {p.userId === currentUserId ? '(You)' : ''}
                  </p>
                  <p className="text-[11px] text-text-secondary">
                    {p.isMuted
                      ? 'Muted'
                      : p.isSpeaking
                      ? 'Speaking...'
                      : 'Listening in voice'}
                  </p>
                </div>
              </div>
              {p.isMuted ? (
                <MicOff className="w-4 h-4 text-status-error shrink-0" />
              ) : (
                <Mic
                  className={`w-4 h-4 shrink-0 ${
                    p.isSpeaking ? 'text-status-online animate-pulse' : 'text-text-secondary'
                  }`}
                />
              )}
            </div>
          ))
        )}
      </div>

      {!hasTurn && (
        <div className="flex items-start gap-2 rounded-2xl bg-bg-card p-3 text-[11px] text-text-muted border border-white/5">
          <Info className="w-4 h-4 text-brand-light shrink-0 mt-0.5" />
          <span>
            WebRTC currently uses public STUN. For restrictive mobile carrier NATs or strict firewalls, configure a TURN server in <code className="text-text-secondary">WEBRTC_ICE_SERVERS</code>.
          </span>
        </div>
      )}
    </div>
  );
}
