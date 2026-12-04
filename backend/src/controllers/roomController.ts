import { Response } from 'express';
import bcrypt from 'bcryptjs';
import { customAlphabet } from 'nanoid';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { Room } from '../models/Room.js';
import { Song } from '../models/Song.js';
import { ListeningHistory } from '../models/ListeningHistory.js';
import { User } from '../models/User.js';
import { Report } from '../models/Report.js';
import { computeAuthoritativePosition } from '../services/roomStateService.js';

const generateRoomCode = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 8);

const createRoomSchema = z.object({
  name: z.string().trim().min(2, 'Room name must be at least 2 characters').max(60),
  description: z.string().trim().max(240).optional().default(''),
  visibility: z.enum(['public', 'private']).default('public'),
  maxParticipants: z.coerce.number().min(2).max(100).default(20),
  password: z.string().max(64).optional(),
  initialSongId: z.string().optional(),
});

const updateSettingsSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(240).optional(),
  visibility: z.enum(['public', 'private']).optional(),
  maxParticipants: z.coerce.number().min(2).max(100).optional(),
  password: z.string().max(64).optional(),
  clearPassword: z.boolean().optional(),
});

export async function createRoom(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = createRoomSchema.parse(req.body);

  let roomId = generateRoomCode();
  while (await Room.exists({ roomId })) {
    roomId = generateRoomCode();
  }

  let initialSong = null;
  if (parsed.initialSongId) {
    initialSong = await Song.findOne({ _id: parsed.initialSongId, status: 'active' });
  }
  if (!initialSong) {
    // Pick a trending playable song so newly created Jams are immediately ready to vibe
    initialSong = await Song.findOne({
      status: 'active',
      audioUrl: { $ne: '' },
      isTrending: true,
    });
  }

  const passwordHash =
    parsed.password && parsed.password.trim().length > 0
      ? await bcrypt.hash(parsed.password.trim(), 10)
      : undefined;

  const user = req.user!;
  const songPlayCounts = new Map<string, number>();
  if (initialSong) {
    songPlayCounts.set(String(initialSong._id), 1);
  }

  const room = await Room.create({
    roomId,
    name: parsed.name,
    description: parsed.description,
    hostId: user._id,
    visibility: parsed.visibility,
    passwordHash,
    maxParticipants: parsed.maxParticipants,
    participants: [
      {
        userId: user._id,
        username: user.username,
        avatar: user.avatar,
        isOnline: true,
        isListening: false,
        isInVoice: false,
        isMuted: true,
        isSpeaking: false,
        joinedAt: new Date(),
      },
    ],
    currentSongId: initialSong?._id,
    playbackPosition: 0,
    isPlaying: false,
    lastSyncAt: new Date(),
    stats: {
      totalListeningSeconds: 0,
      songsPlayedCount: initialSong ? 1 : 0,
      reactionsCount: 0,
      songPlayCounts,
      participantActivity: new Map([[String(user._id), 1]]),
    },
  });

  res.status(201).json({
    room: {
      roomId: room.roomId,
      name: room.name,
      description: room.description,
      visibility: room.visibility,
      maxParticipants: room.maxParticipants,
      requiresPassword: Boolean(room.passwordHash),
      invitePath: `/join/${room.roomId}`,
    },
  });
}

export async function listPublicRooms(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const rooms = await Room.find({ isActive: true, visibility: 'public' })
    .sort({ updatedAt: -1 })
    .limit(20)
    .populate('hostId', 'username avatar')
    .populate('currentSongId', 'title artist artworkUrl language genre');

  res.json({
    rooms: rooms.map((r) => {
      const host = r.hostId as unknown as { username?: string; avatar?: string } | null;
      return {
        roomId: r.roomId,
        name: r.name,
        description: r.description,
        hostName: host?.username || 'Host',
        hostAvatar: host?.avatar || '',
        participantCount: r.participants.filter((p) => p.isOnline).length || r.participants.length,
        maxParticipants: r.maxParticipants,
        requiresPassword: Boolean(r.passwordHash),
        currentSong: r.currentSongId || null,
        isPlaying: r.isPlaying,
        createdAt: r.createdAt,
      };
    }),
  });
}

export async function getRoomPreview(req: AuthenticatedRequest, res: Response): Promise<void> {
  const roomCode = String(req.params.roomId || '').toUpperCase().trim();
  const room = await Room.findOne({ roomId: roomCode })
    .populate('hostId', 'username avatar')
    .populate('currentSongId', 'title artist album artworkUrl language genre duration audioUrl');

  if (!room) {
    res.status(404).json({ error: 'Jam room not found. Check the room ID or invite link.' });
    return;
  }

  if (!room.isActive) {
    res.status(410).json({ error: 'This Jam session has already ended.' });
    return;
  }

  const isKicked = req.userId
    ? room.kickedUserIds.some((id) => String(id) === String(req.userId))
    : false;

  const onlineParticipants = room.participants.filter((p) => p.isOnline);
  const alreadyMember = req.userId
    ? room.participants.some((p) => String(p.userId) === String(req.userId))
    : false;
  const isFull = !alreadyMember && onlineParticipants.length >= room.maxParticipants;

  const host = room.hostId as unknown as { _id?: unknown; username?: string; avatar?: string } | null;
  const currentSong = room.currentSongId as unknown as InstanceType<typeof Song> | null;

  res.json({
    room: {
      roomId: room.roomId,
      name: room.name,
      description: room.description,
      hostId: host?._id ? String(host._id) : String(room.hostId),
      hostName: host?.username || 'Host',
      hostAvatar: host?.avatar || '',
      visibility: room.visibility,
      requiresPassword: Boolean(room.passwordHash),
      isFull,
      isKicked,
      participantCount: onlineParticipants.length,
      maxParticipants: room.maxParticipants,
      participantsPreview: onlineParticipants.slice(0, 6).map((p) => ({
        userId: String(p.userId),
        username: p.username,
        avatar: p.avatar,
      })),
      currentSong,
      isPlaying: room.isPlaying,
      playbackPosition: computeAuthoritativePosition(room, currentSong?.duration),
    },
  });
}

export async function verifyRoomAccess(req: AuthenticatedRequest, res: Response): Promise<void> {
  const roomCode = String(req.params.roomId || '').toUpperCase().trim();
  const { password } = (req.body || {}) as { password?: string };

  const room = await Room.findOne({ roomId: roomCode });
  if (!room) {
    res.status(404).json({ error: 'Jam room not found' });
    return;
  }
  if (!room.isActive) {
    res.status(410).json({ error: 'This Jam session has ended' });
    return;
  }

  if (room.kickedUserIds.some((id) => String(id) === String(req.userId))) {
    res.status(403).json({ error: 'You were removed from this Jam by the host' });
    return;
  }

  const isHost = String(room.hostId) === String(req.userId);
  const onlineCount = room.participants.filter((p) => p.isOnline).length;
  const alreadyIn = room.participants.some((p) => String(p.userId) === String(req.userId));

  if (!alreadyIn && !isHost && onlineCount >= room.maxParticipants) {
    res.status(403).json({ error: 'This Jam room is currently full' });
    return;
  }

  if (room.passwordHash && !isHost && !alreadyIn) {
    if (!password) {
      res.status(401).json({ error: 'Room password is required' });
      return;
    }
    const ok = await bcrypt.compare(password, room.passwordHash);
    if (!ok) {
      res.status(401).json({ error: 'Incorrect room password' });
      return;
    }
  }

  res.json({ allowed: true, roomId: room.roomId });
}

export async function getRoomStats(req: AuthenticatedRequest, res: Response): Promise<void> {
  const roomCode = String(req.params.roomId || '').toUpperCase().trim();
  const room = await Room.findOne({ roomId: roomCode });
  if (!room) {
    res.status(404).json({ error: 'Jam room not found' });
    return;
  }

  let mostPlayedSong = null;
  let topSongId = '';
  let topSongPlays = 0;
  for (const [songId, count] of room.stats.songPlayCounts.entries()) {
    if (count > topSongPlays) {
      topSongPlays = count;
      topSongId = songId;
    }
  }
  if (topSongId) {
    const song = await Song.findById(topSongId).select('title artist artworkUrl');
    if (song) {
      mostPlayedSong = { song, plays: topSongPlays };
    }
  }

  let mostActiveParticipant = null;
  let topUserId = '';
  let topActivity = 0;
  for (const [uid, score] of room.stats.participantActivity.entries()) {
    if (score > topActivity) {
      topActivity = score;
      topUserId = uid;
    }
  }
  if (topUserId) {
    const u = await User.findById(topUserId).select('username avatar');
    if (u) {
      mostActiveParticipant = { user: u, actions: topActivity };
    }
  }

  const history = await ListeningHistory.find({ roomId: roomCode })
    .sort({ timestamp: -1 })
    .limit(20)
    .populate('songId', 'title artist artworkUrl duration')
    .populate('userId', 'username');

  res.json({
    stats: {
      totalListeningSeconds: room.stats.totalListeningSeconds,
      songsPlayedCount: room.stats.songsPlayedCount,
      participantCount: room.participants.filter((p) => p.isOnline).length,
      totalParticipantsJoined: room.participants.length,
      reactionsCount: room.stats.reactionsCount,
      mostPlayedSong,
      mostActiveParticipant,
      listeningHistory: history,
    },
  });
}

export async function updateRoomSettings(req: AuthenticatedRequest, res: Response): Promise<void> {
  const roomCode = String(req.params.roomId || '').toUpperCase().trim();
  const room = await Room.findOne({ roomId: roomCode, isActive: true });
  if (!room) {
    res.status(404).json({ error: 'Active Jam room not found' });
    return;
  }
  if (String(room.hostId) !== String(req.userId)) {
    res.status(403).json({ error: 'Only the room host can update settings' });
    return;
  }

  const parsed = updateSettingsSchema.parse(req.body);
  if (parsed.name !== undefined) room.name = parsed.name;
  if (parsed.description !== undefined) room.description = parsed.description;
  if (parsed.visibility !== undefined) room.visibility = parsed.visibility;
  if (parsed.maxParticipants !== undefined) room.maxParticipants = parsed.maxParticipants;
  if (parsed.clearPassword) {
    room.passwordHash = undefined;
  } else if (parsed.password && parsed.password.trim()) {
    room.passwordHash = await bcrypt.hash(parsed.password.trim(), 10);
  }

  await room.save();
  res.json({
    room: {
      roomId: room.roomId,
      name: room.name,
      description: room.description,
      visibility: room.visibility,
      maxParticipants: room.maxParticipants,
      requiresPassword: Boolean(room.passwordHash),
    },
  });
}

export async function endRoomSession(req: AuthenticatedRequest, res: Response): Promise<void> {
  const roomCode = String(req.params.roomId || '').toUpperCase().trim();
  const room = await Room.findOne({ roomId: roomCode, isActive: true });
  if (!room) {
    res.status(404).json({ error: 'Active Jam room not found' });
    return;
  }
  if (String(room.hostId) !== String(req.userId) && req.user?.role !== 'admin') {
    res.status(403).json({ error: 'Only the host can end this Jam session' });
    return;
  }

  room.isActive = false;
  room.isPlaying = false;
  room.endedAt = new Date();
  await room.save();

  const io = req.app.get('io');
  if (io) {
    io.to(roomCode).emit('room:ended', {
      roomId: roomCode,
      reason: 'The host ended this Jam session.',
    });
  }

  res.json({ message: 'Jam session ended' });
}

export async function submitReport(req: AuthenticatedRequest, res: Response): Promise<void> {
  const schema = z.object({
    targetType: z.enum(['song', 'upload', 'room', 'user']),
    targetId: z.string().min(1),
    reason: z.string().trim().min(3).max(200),
    details: z.string().trim().max(1000).optional().default(''),
  });
  const parsed = schema.parse(req.body);

  const report = await Report.create({
    reporterId: req.user!._id,
    targetType: parsed.targetType,
    targetId: parsed.targetId,
    reason: parsed.reason,
    details: parsed.details,
  });

  res.status(201).json({ report });
}
