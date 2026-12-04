import { Room, IRoom } from '../models/Room.js';
import { Song } from '../models/Song.js';
import { Message } from '../models/Message.js';
import { Vote } from '../models/Vote.js';
import { User } from '../models/User.js';

/**
 * Computes the authoritative server playback position in seconds.
 * If the room is currently playing, elapsed wall-clock time since `lastSyncAt`
 * is added to `playbackPosition`.
 */
export function computeAuthoritativePosition(room: Pick<IRoom, 'isPlaying' | 'playbackPosition' | 'lastSyncAt'>, duration?: number): number {
  let pos = room.playbackPosition || 0;
  if (room.isPlaying && room.lastSyncAt) {
    const elapsedSec = Math.max(0, (Date.now() - new Date(room.lastSyncAt).getTime()) / 1000);
    pos += elapsedSec;
  }
  if (duration && duration > 0) {
    return Math.min(pos, duration);
  }
  return pos;
}

export async function buildRoomSnapshot(roomId: string) {
  const room = await Room.findOne({ roomId: roomId.toUpperCase() })
    .populate('hostId', 'username avatar')
    .populate('currentSongId')
    .populate('queue.songId');

  if (!room) return null;

  const currentSong = room.currentSongId as unknown as (InstanceType<typeof Song> | null);
  const currentPosition = computeAuthoritativePosition(room, currentSong?.duration);

  const [messages, activeVote] = await Promise.all([
    Message.find({ roomId: room.roomId })
      .sort({ timestamp: -1 })
      .limit(60)
      .lean(),
    Vote.findOne({ roomId: room.roomId, status: 'active' }).sort({ createdAt: -1 }).lean(),
  ]);

  const hostDoc = room.hostId as unknown as { _id?: unknown; username?: string; avatar?: string } | null;

  return {
    roomId: room.roomId,
    name: room.name,
    description: room.description,
    hostId: hostDoc?._id ? String(hostDoc._id) : String(room.hostId),
    hostName: hostDoc?.username || 'Host',
    hostAvatar: hostDoc?.avatar || '',
    visibility: room.visibility,
    requiresPassword: Boolean(room.passwordHash),
    maxParticipants: room.maxParticipants,
    isActive: room.isActive,
    participants: room.participants.map((p) => ({
      userId: String(p.userId),
      username: p.username,
      avatar: p.avatar,
      isOnline: p.isOnline,
      isListening: p.isListening,
      isInVoice: p.isInVoice,
      isMuted: p.isMuted,
      isSpeaking: p.isSpeaking,
      joinedAt: p.joinedAt,
    })),
    currentSong: currentSong || null,
    playbackPosition: Number(currentPosition.toFixed(2)),
    isPlaying: room.isPlaying,
    serverTimestamp: Date.now(),
    shuffle: room.shuffle,
    repeat: room.repeat,
    queue: room.queue
      .filter((item) => item.songId)
      .map((item) => ({
        _id: String(item._id),
        song: item.songId,
        addedBy: String(item.addedBy),
        addedByName: item.addedByName,
        addedAt: item.addedAt,
      })),
    messages: messages.reverse(),
    activeVote: activeVote
      ? {
          id: String(activeVote._id),
          type: activeVote.type,
          songTitle: activeVote.songTitle,
          initiatedBy: String(activeVote.initiatedBy),
          initiatedByName: activeVote.initiatedByName,
          yesCount: activeVote.yesVoters.length,
          noCount: activeVote.noVoters.length,
          yesVoters: activeVote.yesVoters.map(String),
          noVoters: activeVote.noVoters.map(String),
          eligibleCount: activeVote.eligibleCount,
          threshold: activeVote.threshold,
          status: activeVote.status,
        }
      : null,
  };
}

export async function advanceToNextSong(room: IRoom): Promise<{ songChanged: boolean; song: InstanceType<typeof Song> | null }> {
  if (room.repeat === 'one' && room.currentSongId) {
    room.playbackPosition = 0;
    room.lastSyncAt = new Date();
    room.isPlaying = true;
    await room.save();
    const current = await Song.findById(room.currentSongId);
    return { songChanged: true, song: current };
  }

  const prevSongId = room.currentSongId;

  if (room.queue.length > 0) {
    let nextIndex = 0;
    if (room.shuffle && room.queue.length > 1) {
      nextIndex = Math.floor(Math.random() * room.queue.length);
    }
    const [nextItem] = room.queue.splice(nextIndex, 1);

    if (room.repeat === 'all' && prevSongId) {
      room.queue.push({
        songId: prevSongId,
        addedBy: room.hostId,
        addedByName: 'Auto Repeat',
        addedAt: new Date(),
      });
    }

    room.currentSongId = nextItem.songId;
    room.playbackPosition = 0;
    room.lastSyncAt = new Date();
    room.isPlaying = true;
    room.stats.songsPlayedCount += 1;

    const songKey = String(nextItem.songId);
    room.stats.songPlayCounts.set(songKey, (room.stats.songPlayCounts.get(songKey) || 0) + 1);
    await room.save();

    const nextSong = await Song.findById(nextItem.songId);
    if (nextSong) {
      await Song.updateOne({ _id: nextSong._id }, { $inc: { playCount: 1 } });
    }
    return { songChanged: true, song: nextSong };
  }

  // Queue empty: if repeat all is enabled, replay current song
  if (room.repeat === 'all' && prevSongId) {
    room.playbackPosition = 0;
    room.lastSyncAt = new Date();
    room.isPlaying = true;
    await room.save();
    const current = await Song.findById(prevSongId);
    return { songChanged: true, song: current };
  }

  // Otherwise stop cleanly at end
  room.isPlaying = false;
  room.playbackPosition = 0;
  room.lastSyncAt = new Date();
  await room.save();
  return { songChanged: false, song: null };
}

export async function incrementParticipantActivity(roomId: string, userId: string, weight = 1) {
  await Room.updateOne(
    { roomId: roomId.toUpperCase() },
    { $inc: { [`stats.participantActivity.${userId}`]: weight } }
  );
}

export async function recordRoomSongStarted(room: IRoom, songId: string) {
  const key = String(songId);
  room.stats.songsPlayedCount += 1;
  room.stats.songPlayCounts.set(key, (room.stats.songPlayCounts.get(key) || 0) + 1);
  await Song.updateOne({ _id: songId }, { $inc: { playCount: 1 } });
}

export async function resolveUserBrief(userId: string) {
  return User.findById(userId).select('username avatar');
}
