import { Crown, Mic, MicOff, UserX, Settings, Power } from 'lucide-react';
import { RoomParticipant } from '../../types';
import { Avatar } from '../Avatar';

interface ParticipantsPanelProps {
  participants: RoomParticipant[];
  hostId: string;
  currentUserId?: string;
  isHost: boolean;
  onKickParticipant: (userId: string) => void;
  onOpenSettings: () => void;
  onEndSession: () => void;
}

export function ParticipantsPanel({
  participants,
  hostId,
  currentUserId,
  isHost,
  onKickParticipant,
  onOpenSettings,
  onEndSession,
}: ParticipantsPanelProps) {
  const onlineList = participants.filter((p) => p.isOnline);

  return (
    <div className="flex-1 min-h-0 flex flex-col space-y-3">
      {isHost && (
        <div className="flex items-center gap-2">
          <button
            onClick={onOpenSettings}
            className="flex-1 py-2.5 rounded-xl bg-bg-card hover:bg-[#303030] text-xs font-semibold text-text-primary flex items-center justify-center gap-1.5 transition"
          >
            <Settings className="w-4 h-4 text-brand-light" />
            Room Settings
          </button>
          <button
            onClick={onEndSession}
            className="flex-1 py-2.5 rounded-xl bg-status-error/15 hover:bg-status-error/25 text-xs font-semibold text-red-300 flex items-center justify-center gap-1.5 transition"
          >
            <Power className="w-4 h-4" />
            End Session
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto space-y-2 pr-1">
        {onlineList.map((p) => {
          const isRoomHost = p.userId === hostId;
          const isMe = p.userId === currentUserId;
          let statusLabel = p.isListening ? 'Listening' : 'Joined';
          if (p.isInVoice) {
            statusLabel = p.isMuted ? 'Muted' : p.isSpeaking ? 'Speaking' : 'In Voice';
          }

          return (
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
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-semibold text-text-primary truncate">
                      {p.username} {isMe ? '(You)' : ''}
                    </p>
                    {isRoomHost && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-purple/25 text-[10px] font-bold text-brand-light shrink-0">
                        <Crown className="w-3 h-3" /> Host
                      </span>
                    )}
                  </div>
                  <p
                    className={`text-[11px] ${
                      statusLabel === 'Speaking'
                        ? 'text-status-online font-medium'
                        : statusLabel === 'Muted'
                        ? 'text-status-warning'
                        : 'text-text-secondary'
                    }`}
                  >
                    {statusLabel}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {p.isInVoice &&
                  (p.isMuted ? (
                    <MicOff className="w-4 h-4 text-text-muted" />
                  ) : (
                    <Mic className="w-4 h-4 text-status-online" />
                  ))}

                {isHost && !isRoomHost && (
                  <button
                    onClick={() => onKickParticipant(p.userId)}
                    className="p-2 rounded-xl bg-bg-input hover:bg-status-error/20 text-text-muted hover:text-status-error transition"
                    title={`Remove ${p.username}`}
                  >
                    <UserX className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
