import mongoose from 'mongoose';
import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { verifyAuthToken } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { Room } from '../models/Room.js';
import { Song } from '../models/Song.js';
import { Message } from '../models/Message.js';
import { Reaction, ALLOWED_EMOJIS } from '../models/Reaction.js';
import { Vote } from '../models/Vote.js';
import { ListeningHistory } from '../models/ListeningHistory.js';
import {
  advanceToNextSong,
  buildRoomSnapshot,
  computeAuthoritativePosition,
  incrementParticipantActivity,
  recordRoomSongStarted,
} from '../services/roomStateService.js';

interface AuthedSocket extends Socket {
  data: {
    userId: string;
    username: string;
    avatar: string;
    roomId?: string;
    chatTimestamps?: number[];
  };
}

// Track active socket IDs per userId within a room for targeted WebRTC signaling
const userRoomSockets = new Map<string, Set<string>>();

function socketKey(roomId: string, userId: string): string {
  return `${roomId.toUpperCase()}:${userId}`;
}

function registerUserSocket(roomId: string, userId: string, socketId: string) {
  const key = socketKey(roomId, userId);
  if (!userRoomSockets.has(key)) {
    userRoomSockets.set(key, new Set());
  }
  userRoomSockets.get(key)!.add(socketId);
}

function unregisterUserSocket(roomId: string, userId: string, socketId: string): number {
  const key = socketKey(roomId, userId);
  const set = userRoomSockets.get(key);
  if (!set) return 0;
  set.delete(socketId);
  if (set.size === 0) {
    userRoomSockets.delete(key);
    return 0;
  }
  return set.size;
}

function emitToUserInRoom(io: Server, roomId: string, targetUserId: string, event: string, payload: unknown) {
  const set = userRoomSockets.get(socketKey(roomId, targetUserId));
  if (!set) return;
  for (const sid of set) {
    io.to(sid).emit(event, payload);
  }
}

export function initializeSocketIO(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: env.clientUrl.split(',').map((s) => s.trim()),
      credentials: true,
    },
    pingTimeout: 20000,
    pingInterval: 10000,
  });

  // Authenticate every Socket.IO handshake using JWT
  io.use(async (socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        (socket.handshake.query?.token as string | undefined);

      if (!token) {
        return next(new Error('Authentication token required'));
      }

      const decoded = verifyAuthToken(token);
      const user = await User.findById(decoded.userId).select('username avatar role');
      if (!user) {
        return next(new Error('User not found'));
      }

      socket.data.userId = String(user._id);
      socket.data.username = user.username;
      socket.data.avatar = user.avatar;
      socket.data.chatTimestamps = [];
      next();
    } catch {
      next(new Error('Invalid authentication token'));
    }
  });

  // Periodic authoritative sync heartbeat every 10s for playing rooms
  const syncInterval = setInterval(async () => {
    try {
      const activeRooms = await Room.find({ isActive: true, isPlaying: true }).populate('currentSongId');
      for (const room of activeRooms) {
        const currentSong = room.currentSongId as unknown as InstanceType<typeof Song> | null;
        if (!currentSong) continue;

        const pos = computeAuthoritativePosition(room, currentSong.duration);
        const onlineCount = room.participants.filter((p) => p.isOnline).length;
        if (onlineCount > 0) {
          room.stats.totalListeningSeconds += 10 * onlineCount;
          await Room.updateOne(
            { _id: room._id },
            { $inc: { 'stats.totalListeningSeconds': 10 * onlineCount } }
          );
        }

        // Auto-advance if track has naturally finished on the server clock
        if (currentSong.duration > 0 && pos >= currentSong.duration - 0.3) {
          const freshRoom = await Room.findById(room._id);
          if (freshRoom && freshRoom.isPlaying) {
            const { song } = await advanceToNextSong(freshRoom);
            const updatedSnap = await buildRoomSnapshot(freshRoom.roomId);
            if (updatedSnap) {
              io.to(freshRoom.roomId).emit('player:sync', {
                currentSong: song,
                playbackPosition: 0,
                isPlaying: freshRoom.isPlaying,
                shuffle: freshRoom.shuffle,
                repeat: freshRoom.repeat,
                serverTimestamp: Date.now(),
              });
              io.to(freshRoom.roomId).emit('queue:update', { queue: updatedSnap.queue });
            }
          }
        } else {
          io.to(room.roomId).emit('player:sync', {
            currentSong,
            playbackPosition: Number(pos.toFixed(2)),
            isPlaying: room.isPlaying,
            shuffle: room.shuffle,
            repeat: room.repeat,
            serverTimestamp: Date.now(),
          });
        }
      }
    } catch (err) {
      console.error('[Socket Sync Heartbeat Error]', err);
    }
  }, 10000);
  syncInterval.unref();

  httpServer.on('close', () => clearInterval(syncInterval));
  io.on('close', () => clearInterval(syncInterval));

  io.on('connection', (rawSocket) => {
    const socket = rawSocket as AuthedSocket;

    socket.on('room:join', async (payload: { roomId: string; password?: string }, ack?: (res: unknown) => void) => {
      try {
        const roomCode = String(payload?.roomId || '').toUpperCase().trim();
        const room = await Room.findOne({ roomId: roomCode });

        if (!room || !room.isActive) {
          ack?.({ error: 'Jam room not found or has ended' });
          return;
        }

        const userId = socket.data.userId;
        if (room.kickedUserIds.some((id) => String(id) === userId)) {
          ack?.({ error: 'You were removed from this Jam by the host' });
          return;
        }

        const isHost = String(room.hostId) === userId;
        const existingParticipant = room.participants.find((p) => String(p.userId) === userId);
        const onlineCount = room.participants.filter((p) => p.isOnline).length;

        if (!existingParticipant && !isHost && onlineCount >= room.maxParticipants) {
          ack?.({ error: 'This Jam room is full' });
          return;
        }

        if (room.passwordHash && !isHost && !existingParticipant) {
          const validPwd = payload?.password
            ? await bcrypt.compare(payload.password, room.passwordHash)
            : false;
          if (!validPwd) {
            ack?.({ error: 'Incorrect room password' });
            return;
          }
        }

        // Leave previous room cleanly if switching rooms
        if (socket.data.roomId && socket.data.roomId !== roomCode) {
          await handleLeaveRoom(io, socket, socket.data.roomId);
        }

        await socket.join(roomCode);
        socket.data.roomId = roomCode;
        registerUserSocket(roomCode, userId, socket.id);

        if (existingParticipant) {
          existingParticipant.isOnline = true;
          existingParticipant.username = socket.data.username;
          existingParticipant.avatar = socket.data.avatar;
        } else {
          room.participants.push({
            userId: new mongoose.Types.ObjectId(userId),
            username: socket.data.username,
            avatar: socket.data.avatar,
            isOnline: true,
            isListening: false,
            isInVoice: false,
            isMuted: true,
            isSpeaking: false,
            joinedAt: new Date(),
          });
        }
        await room.save();

        const snapshot = await buildRoomSnapshot(roomCode);
        if (!snapshot) {
          ack?.({ error: 'Unable to load room state' });
          return;
        }

        // Send full authoritative room state to the joining user
        socket.emit('room:state', snapshot);
        // Broadcast updated participant list & notification to everyone in room
        io.to(roomCode).emit('room:participants', { participants: snapshot.participants });
        socket.to(roomCode).emit('room:notification', {
          type: 'join',
          message: `${socket.data.username} joined the Jam`,
          timestamp: Date.now(),
        });

        ack?.({ ok: true, snapshot });
      } catch (err) {
        console.error('[room:join error]', err);
        ack?.({ error: 'Failed to join Jam room' });
      }
    });

    socket.on('room:leave', async () => {
      if (socket.data.roomId) {
        await handleLeaveRoom(io, socket, socket.data.roomId);
      }
    });

    socket.on('room:listening', async (payload: { isListening: boolean }) => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;

      const room = await Room.findOne({ roomId: roomCode, isActive: true });
      if (!room) return;
      const p = room.participants.find((item) => String(item.userId) === socket.data.userId);
      if (p) {
        p.isListening = Boolean(payload?.isListening);
        await room.save();
        io.to(roomCode).emit('room:participants', {
          participants: room.participants.map((part) => ({
            userId: String(part.userId),
            username: part.username,
            avatar: part.avatar,
            isOnline: part.isOnline,
            isListening: part.isListening,
            isInVoice: part.isInVoice,
            isMuted: part.isMuted,
            isSpeaking: part.isSpeaking,
            joinedAt: part.joinedAt,
          })),
        });
      }
    });

    socket.on('room:kick', async (payload: { targetUserId: string }, ack?: (res: unknown) => void) => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;

      const room = await Room.findOne({ roomId: roomCode, isActive: true });
      if (!room) return;
      if (String(room.hostId) !== socket.data.userId) {
        ack?.({ error: 'Only the host can remove participants' });
        return;
      }
      if (payload.targetUserId === socket.data.userId) {
        ack?.({ error: 'Host cannot remove themselves' });
        return;
      }

      const targetId = payload.targetUserId;
      const removed = room.participants.find((p) => String(p.userId) === targetId);
      room.participants = room.participants.filter((p) => String(p.userId) !== targetId);
      if (!room.kickedUserIds.some((id) => String(id) === targetId)) {
        room.kickedUserIds.push(new mongoose.Types.ObjectId(targetId));
      }
      await room.save();

      emitToUserInRoom(io, roomCode, targetId, 'room:kicked', {
        roomId: roomCode,
        reason: 'You were removed from this Jam by the host.',
      });

      const targetSocketIds = userRoomSockets.get(socketKey(roomCode, targetId));
      if (targetSocketIds) {
        for (const sid of targetSocketIds) {
          const targetSock = io.sockets.sockets.get(sid) as AuthedSocket | undefined;
          targetSock?.leave(roomCode);
          if (targetSock) targetSock.data.roomId = undefined;
        }
        userRoomSockets.delete(socketKey(roomCode, targetId));
      }

      const snapshot = await buildRoomSnapshot(roomCode);
      if (snapshot) {
        io.to(roomCode).emit('room:participants', { participants: snapshot.participants });
        io.to(roomCode).emit('voice:peer-left', { userId: targetId });
        if (removed) {
          io.to(roomCode).emit('room:notification', {
            type: 'leave',
            message: `${removed.username} was removed by the host`,
            timestamp: Date.now(),
          });
        }
      }
      ack?.({ ok: true });
    });

    socket.on('room:invite', (payload: { method?: string }) => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;
      socket.to(roomCode).emit('room:notification', {
        type: 'invite',
        message: `${socket.data.username} copied an invite link (${payload?.method || 'link'})`,
        timestamp: Date.now(),
      });
    });

    // ---------------- PLAYBACK SYNCHRONIZATION ----------------
    socket.on('player:play', async (payload: { songId?: string; position?: number }) => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;

      const room = await Room.findOne({ roomId: roomCode, isActive: true });
      if (!room) return;

      let songChanged = false;
      if (payload?.songId && String(room.currentSongId) !== payload.songId) {
        const song = await Song.findOne({ _id: payload.songId, status: 'active' });
        if (!song || !song.audioUrl) return;
        room.currentSongId = song._id as mongoose.Types.ObjectId;
        room.playbackPosition = typeof payload.position === 'number' ? Math.max(0, payload.position) : 0;
        songChanged = true;
        await recordRoomSongStarted(room, String(song._id));
      } else if (typeof payload?.position === 'number') {
        room.playbackPosition = Math.max(0, payload.position);
      } else {
        room.playbackPosition = computeAuthoritativePosition(room);
      }

      room.isPlaying = true;
      room.lastSyncAt = new Date();
      await room.save();
      await incrementParticipantActivity(roomCode, socket.data.userId, 1);

      const currentSong = room.currentSongId ? await Song.findById(room.currentSongId) : null;
      if (songChanged && currentSong) {
        await ListeningHistory.create({
          userId: socket.data.userId,
          roomId: roomCode,
          songId: currentSong._id,
          duration: currentSong.duration,
        });
      }

      io.to(roomCode).emit('player:sync', {
        currentSong,
        playbackPosition: Number(room.playbackPosition.toFixed(2)),
        isPlaying: true,
        shuffle: room.shuffle,
        repeat: room.repeat,
        serverTimestamp: Date.now(),
        triggeredBy: socket.data.username,
      });
    });

    socket.on('player:pause', async (payload: { position?: number }) => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;

      const room = await Room.findOne({ roomId: roomCode, isActive: true }).populate('currentSongId');
      if (!room) return;

      const currentSong = room.currentSongId as unknown as InstanceType<typeof Song> | null;
      const computedPos =
        typeof payload?.position === 'number'
          ? Math.max(0, payload.position)
          : computeAuthoritativePosition(room, currentSong?.duration);

      if (room.isPlaying && room.lastSyncAt) {
        const elapsed = Math.max(0, Math.round((Date.now() - room.lastSyncAt.getTime()) / 1000));
        const onlineCount = Math.max(1, room.participants.filter((p) => p.isOnline).length);
        room.stats.totalListeningSeconds += Math.min(elapsed, 600) * onlineCount;
      }

      room.isPlaying = false;
      room.playbackPosition = computedPos;
      room.lastSyncAt = new Date();
      await room.save();

      io.to(roomCode).emit('player:sync', {
        currentSong,
        playbackPosition: Number(room.playbackPosition.toFixed(2)),
        isPlaying: false,
        shuffle: room.shuffle,
        repeat: room.repeat,
        serverTimestamp: Date.now(),
        triggeredBy: socket.data.username,
      });
    });

    socket.on('player:seek', async (payload: { position: number }) => {
      const roomCode = socket.data.roomId;
      if (!roomCode || typeof payload?.position !== 'number') return;

      const room = await Room.findOne({ roomId: roomCode, isActive: true }).populate('currentSongId');
      if (!room) return;

      const currentSong = room.currentSongId as unknown as InstanceType<typeof Song> | null;
      const maxDur = currentSong?.duration || 3600;
      const clamped = Math.max(0, Math.min(payload.position, maxDur));

      room.playbackPosition = clamped;
      room.lastSyncAt = new Date();
      await room.save();

      io.to(roomCode).emit('player:sync', {
        currentSong,
        playbackPosition: Number(clamped.toFixed(2)),
        isPlaying: room.isPlaying,
        shuffle: room.shuffle,
        repeat: room.repeat,
        serverTimestamp: Date.now(),
        triggeredBy: socket.data.username,
      });
    });

    socket.on('player:next', async () => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;
      const room = await Room.findOne({ roomId: roomCode, isActive: true });
      if (!room) return;

      const { song } = await advanceToNextSong(room);
      await incrementParticipantActivity(roomCode, socket.data.userId, 1);
      const snapshot = await buildRoomSnapshot(roomCode);

      io.to(roomCode).emit('player:sync', {
        currentSong: song,
        playbackPosition: 0,
        isPlaying: room.isPlaying,
        shuffle: room.shuffle,
        repeat: room.repeat,
        serverTimestamp: Date.now(),
        triggeredBy: socket.data.username,
      });
      if (snapshot) {
        io.to(roomCode).emit('queue:update', { queue: snapshot.queue });
      }
    });

    socket.on('player:previous', async () => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;
      const room = await Room.findOne({ roomId: roomCode, isActive: true }).populate('currentSongId');
      if (!room) return;

      room.playbackPosition = 0;
      room.lastSyncAt = new Date();
      await room.save();

      io.to(roomCode).emit('player:sync', {
        currentSong: room.currentSongId,
        playbackPosition: 0,
        isPlaying: room.isPlaying,
        shuffle: room.shuffle,
        repeat: room.repeat,
        serverTimestamp: Date.now(),
        triggeredBy: socket.data.username,
      });
    });

    socket.on('player:toggle-shuffle', async () => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;
      const room = await Room.findOne({ roomId: roomCode, isActive: true }).populate('currentSongId');
      if (!room) return;

      room.shuffle = !room.shuffle;
      await room.save();

      const currentSong = room.currentSongId as unknown as InstanceType<typeof Song> | null;
      io.to(roomCode).emit('player:sync', {
        currentSong,
        playbackPosition: Number(computeAuthoritativePosition(room, currentSong?.duration).toFixed(2)),
        isPlaying: room.isPlaying,
        shuffle: room.shuffle,
        repeat: room.repeat,
        serverTimestamp: Date.now(),
      });
    });

    socket.on('player:cycle-repeat', async () => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;
      const room = await Room.findOne({ roomId: roomCode, isActive: true }).populate('currentSongId');
      if (!room) return;

      const order: Array<'off' | 'all' | 'one'> = ['off', 'all', 'one'];
      room.repeat = order[(order.indexOf(room.repeat) + 1) % order.length];
      await room.save();

      const currentSong = room.currentSongId as unknown as InstanceType<typeof Song> | null;
      io.to(roomCode).emit('player:sync', {
        currentSong,
        playbackPosition: Number(computeAuthoritativePosition(room, currentSong?.duration).toFixed(2)),
        isPlaying: room.isPlaying,
        shuffle: room.shuffle,
        repeat: room.repeat,
        serverTimestamp: Date.now(),
      });
    });

    socket.on('player:ended', async (payload: { songId?: string }) => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;

      const room = await Room.findOne({ roomId: roomCode, isActive: true });
      if (!room || !room.isPlaying) return;
      if (payload?.songId && String(room.currentSongId) !== payload.songId) return;

      // Prevent premature skip if server clock shows more than 2 seconds remaining
      const currentSong = room.currentSongId ? await Song.findById(room.currentSongId) : null;
      const pos = computeAuthoritativePosition(room, currentSong?.duration);
      if (currentSong && pos < currentSong.duration - 2.5) {
        return;
      }

      const { song } = await advanceToNextSong(room);
      const snapshot = await buildRoomSnapshot(roomCode);
      io.to(roomCode).emit('player:sync', {
        currentSong: song,
        playbackPosition: 0,
        isPlaying: room.isPlaying,
        shuffle: room.shuffle,
        repeat: room.repeat,
        serverTimestamp: Date.now(),
      });
      if (snapshot) {
        io.to(roomCode).emit('queue:update', { queue: snapshot.queue });
      }
    });

    socket.on('player:request-sync', async () => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;
      const room = await Room.findOne({ roomId: roomCode, isActive: true }).populate('currentSongId');
      if (!room) return;
      const currentSong = room.currentSongId as unknown as InstanceType<typeof Song> | null;

      socket.emit('player:sync', {
        currentSong,
        playbackPosition: Number(computeAuthoritativePosition(room, currentSong?.duration).toFixed(2)),
        isPlaying: room.isPlaying,
        shuffle: room.shuffle,
        repeat: room.repeat,
        serverTimestamp: Date.now(),
      });
    });

    // ---------------- LIVE CHAT ----------------
    socket.on('chat:message', async (payload: { message: string }, ack?: (res: unknown) => void) => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;

      const text = String(payload?.message || '').trim();
      if (!text || text.length > 1000) {
        ack?.({ error: 'Message must be between 1 and 1000 characters' });
        return;
      }

      // Simple per-socket anti-spam rate limiter: max 5 messages per 4 seconds
      const now = Date.now();
      const recent = (socket.data.chatTimestamps || []).filter((t) => now - t < 4000);
      if (recent.length >= 5) {
        ack?.({ error: 'You are sending messages too fast. Please wait a moment.' });
        return;
      }
      recent.push(now);
      socket.data.chatTimestamps = recent;

      const msg = await Message.create({
        roomId: roomCode,
        senderId: socket.data.userId,
        senderName: socket.data.username,
        senderAvatar: socket.data.avatar,
        message: text,
        type: 'chat',
        timestamp: new Date(),
      });

      await incrementParticipantActivity(roomCode, socket.data.userId, 1);

      io.to(roomCode).emit('chat:message', {
        _id: String(msg._id),
        roomId: msg.roomId,
        senderId: String(msg.senderId),
        senderName: msg.senderName,
        senderAvatar: msg.senderAvatar,
        message: msg.message,
        type: msg.type,
        timestamp: msg.timestamp,
      });
      ack?.({ ok: true });
    });

    socket.on('chat:typing', (payload: { isTyping: boolean }) => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;
      socket.to(roomCode).emit('chat:typing', {
        userId: socket.data.userId,
        username: socket.data.username,
        isTyping: Boolean(payload?.isTyping),
      });
    });

    // ---------------- EMOJI REACTIONS ----------------
    socket.on('reaction:new', async (payload: { emoji: string }) => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;
      const emoji = String(payload?.emoji || '');
      if (!ALLOWED_EMOJIS.includes(emoji as (typeof ALLOWED_EMOJIS)[number])) return;

      const room = await Room.findOne({ roomId: roomCode, isActive: true });
      if (!room) return;

      await Reaction.create({
        roomId: roomCode,
        userId: socket.data.userId,
        username: socket.data.username,
        songId: room.currentSongId,
        emoji,
      });

      await Room.updateOne(
        { _id: room._id },
        {
          $inc: {
            'stats.reactionsCount': 1,
            [`stats.participantActivity.${socket.data.userId}`]: 1,
          },
        }
      );

      io.to(roomCode).emit('reaction:new', {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        emoji,
        userId: socket.data.userId,
        username: socket.data.username,
        timestamp: Date.now(),
      });
    });

    // ---------------- SHARED QUEUE ----------------
    socket.on('queue:add', async (payload: { songId: string }, ack?: (res: unknown) => void) => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;

      const [room, song] = await Promise.all([
        Room.findOne({ roomId: roomCode, isActive: true }),
        Song.findOne({ _id: payload?.songId, status: 'active' }),
      ]);

      if (!room || !song) {
        ack?.({ error: 'Song or active Jam room not found' });
        return;
      }

      if (!song.audioUrl) {
        ack?.({ error: 'This catalogue placeholder does not have licensed audio attached yet' });
        return;
      }

      // If nothing is currently loaded, start playing immediately
      if (!room.currentSongId) {
        room.currentSongId = song._id as mongoose.Types.ObjectId;
        room.playbackPosition = 0;
        room.isPlaying = true;
        room.lastSyncAt = new Date();
        await recordRoomSongStarted(room, String(song._id));
        await room.save();

        io.to(roomCode).emit('player:sync', {
          currentSong: song,
          playbackPosition: 0,
          isPlaying: true,
          shuffle: room.shuffle,
          repeat: room.repeat,
          serverTimestamp: Date.now(),
        });
      } else {
        room.queue.push({
          songId: song._id as mongoose.Types.ObjectId,
          addedBy: new mongoose.Types.ObjectId(socket.data.userId),
          addedByName: socket.data.username,
          addedAt: new Date(),
        });
        await room.save();
      }

      await incrementParticipantActivity(roomCode, socket.data.userId, 2);
      const snapshot = await buildRoomSnapshot(roomCode);
      if (snapshot) {
        io.to(roomCode).emit('queue:update', { queue: snapshot.queue });
        io.to(roomCode).emit('room:notification', {
          type: 'queue',
          message: `${socket.data.username} added "${song.title}" to the queue`,
          timestamp: Date.now(),
        });
      }
      ack?.({ ok: true });
    });

    socket.on('queue:remove', async (payload: { queueItemId: string }, ack?: (res: unknown) => void) => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;

      const room = await Room.findOne({ roomId: roomCode, isActive: true });
      if (!room) return;

      const idx = room.queue.findIndex((item) => String(item._id) === payload?.queueItemId);
      if (idx === -1) {
        ack?.({ error: 'Queue item not found' });
        return;
      }

      const item = room.queue[idx];
      const isHost = String(room.hostId) === socket.data.userId;
      const isAdder = String(item.addedBy) === socket.data.userId;
      if (!isHost && !isAdder) {
        ack?.({ error: 'Only the host or the user who added this song can remove it' });
        return;
      }

      room.queue.splice(idx, 1);
      await room.save();
      const snapshot = await buildRoomSnapshot(roomCode);
      if (snapshot) {
        io.to(roomCode).emit('queue:update', { queue: snapshot.queue });
      }
      ack?.({ ok: true });
    });

    socket.on('queue:reorder', async (payload: { fromIndex: number; toIndex: number }, ack?: (res: unknown) => void) => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;

      const room = await Room.findOne({ roomId: roomCode, isActive: true });
      if (!room) return;

      const { fromIndex, toIndex } = payload || {};
      if (
        typeof fromIndex !== 'number' ||
        typeof toIndex !== 'number' ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= room.queue.length ||
        toIndex >= room.queue.length
      ) {
        ack?.({ error: 'Invalid queue indices' });
        return;
      }

      const [moved] = room.queue.splice(fromIndex, 1);
      room.queue.splice(toIndex, 0, moved);
      await room.save();

      const snapshot = await buildRoomSnapshot(roomCode);
      if (snapshot) {
        io.to(roomCode).emit('queue:update', { queue: snapshot.queue });
      }
      ack?.({ ok: true });
    });

    // ---------------- GROUP VOTING ----------------
    socket.on(
      'vote:create',
      async (
        payload: { type: 'skip' | 'next' | 'remove'; targetQueueItemId?: string },
        ack?: (res: unknown) => void
      ) => {
        const roomCode = socket.data.roomId;
        if (!roomCode) return;

        const room = await Room.findOne({ roomId: roomCode, isActive: true }).populate('currentSongId');
        if (!room) return;

        const existingActive = await Vote.findOne({ roomId: roomCode, status: 'active' });
        if (existingActive) {
          ack?.({ error: 'A vote is already in progress in this Jam' });
          return;
        }

        const currentSong = room.currentSongId as unknown as InstanceType<typeof Song> | null;
        let songTitle = currentSong?.title || 'Current Track';

        if (payload.type === 'remove' && payload.targetQueueItemId) {
          const qItem = room.queue.find((q) => String(q._id) === payload.targetQueueItemId);
          if (!qItem) {
            ack?.({ error: 'Target queue song not found' });
            return;
          }
          const targetSong = await Song.findById(qItem.songId);
          songTitle = targetSong?.title || 'Queued Song';
        } else if (!currentSong) {
          ack?.({ error: 'No song is currently playing to skip' });
          return;
        }

        const onlineCount = Math.max(1, room.participants.filter((p) => p.isOnline).length);
        const threshold = Math.floor(onlineCount / 2) + 1;

        const vote = await Vote.create({
          roomId: roomCode,
          type: payload.type || 'skip',
          songId: currentSong?._id,
          songTitle,
          targetQueueItemId: payload.targetQueueItemId,
          initiatedBy: socket.data.userId,
          initiatedByName: socket.data.username,
          yesVoters: [socket.data.userId],
          noVoters: [],
          eligibleCount: onlineCount,
          threshold,
          status: 'active',
        });

        await incrementParticipantActivity(roomCode, socket.data.userId, 1);

        // If threshold is already met (e.g. 1 listener in room), execute immediately
        if (vote.yesVoters.length >= vote.threshold) {
          await finalizeVotePassed(io, roomCode, vote);
        } else {
          const formatted = formatVote(vote);
          io.to(roomCode).emit('vote:update', formatted);
          io.to(roomCode).emit('room:notification', {
            type: 'vote',
            message: `${socket.data.username} started a vote to ${vote.type} "${vote.songTitle}"`,
            timestamp: Date.now(),
          });
        }
        ack?.({ ok: true });
      }
    );

    socket.on(
      'vote:cast',
      async (payload: { voteId: string; choice: 'yes' | 'no' }, ack?: (res: unknown) => void) => {
        const roomCode = socket.data.roomId;
        if (!roomCode) return;

        const vote = await Vote.findOne({ _id: payload?.voteId, roomId: roomCode, status: 'active' });
        if (!vote) {
          ack?.({ error: 'Vote is no longer active' });
          return;
        }

        const uid = socket.data.userId;
        const alreadyVoted =
          vote.yesVoters.some((id) => String(id) === uid) ||
          vote.noVoters.some((id) => String(id) === uid);

        if (alreadyVoted) {
          ack?.({ error: 'You have already voted in this poll' });
          return;
        }

        if (payload.choice === 'yes') {
          vote.yesVoters.push(new mongoose.Types.ObjectId(uid));
        } else {
          vote.noVoters.push(new mongoose.Types.ObjectId(uid));
        }

        await incrementParticipantActivity(roomCode, uid, 1);

        if (vote.yesVoters.length >= vote.threshold) {
          await finalizeVotePassed(io, roomCode, vote);
        } else if (vote.noVoters.length > vote.eligibleCount - vote.threshold) {
          vote.status = 'rejected';
          await vote.save();
          io.to(roomCode).emit('vote:result', {
            ...formatVote(vote),
            outcome: 'rejected',
            message: `Vote to ${vote.type} "${vote.songTitle}" did not pass.`,
          });
        } else {
          await vote.save();
          io.to(roomCode).emit('vote:update', formatVote(vote));
        }
        ack?.({ ok: true });
      }
    );

    // ---------------- WEBRTC VOICE CHAT SIGNALING ----------------
    socket.on('voice:join', async () => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;

      const room = await Room.findOne({ roomId: roomCode, isActive: true });
      if (!room) return;

      const participant = room.participants.find((p) => String(p.userId) === socket.data.userId);
      if (participant) {
        participant.isInVoice = true;
        participant.isMuted = false;
        await room.save();
      }

      const voicePeers = room.participants
        .filter((p) => p.isOnline && p.isInVoice && String(p.userId) !== socket.data.userId)
        .map((p) => ({ userId: String(p.userId), username: p.username, avatar: p.avatar }));

      // Send existing voice peers to the joiner so they initiate WebRTC offers
      socket.emit('voice:peers', { peers: voicePeers });
      socket.to(roomCode).emit('voice:peer-joined', {
        userId: socket.data.userId,
        username: socket.data.username,
        avatar: socket.data.avatar,
      });

      const snapshot = await buildRoomSnapshot(roomCode);
      if (snapshot) {
        io.to(roomCode).emit('room:participants', { participants: snapshot.participants });
      }
    });

    socket.on('voice:leave', async () => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;

      const room = await Room.findOne({ roomId: roomCode, isActive: true });
      if (!room) return;

      const participant = room.participants.find((p) => String(p.userId) === socket.data.userId);
      if (participant) {
        participant.isInVoice = false;
        participant.isMuted = true;
        participant.isSpeaking = false;
        await room.save();
      }

      socket.to(roomCode).emit('voice:peer-left', { userId: socket.data.userId });
      const snapshot = await buildRoomSnapshot(roomCode);
      if (snapshot) {
        io.to(roomCode).emit('room:participants', { participants: snapshot.participants });
      }
    });

    socket.on('voice:mute-state', async (payload: { isMuted: boolean }) => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;
      const room = await Room.findOne({ roomId: roomCode, isActive: true });
      if (!room) return;

      const participant = room.participants.find((p) => String(p.userId) === socket.data.userId);
      if (participant) {
        participant.isMuted = Boolean(payload?.isMuted);
        if (participant.isMuted) participant.isSpeaking = false;
        await room.save();
      }
      const snapshot = await buildRoomSnapshot(roomCode);
      if (snapshot) {
        io.to(roomCode).emit('room:participants', { participants: snapshot.participants });
      }
    });

    socket.on('voice:speaking', async (payload: { isSpeaking: boolean }) => {
      const roomCode = socket.data.roomId;
      if (!roomCode) return;
      const room = await Room.findOne({ roomId: roomCode, isActive: true });
      if (!room) return;

      const participant = room.participants.find((p) => String(p.userId) === socket.data.userId);
      if (participant) {
        participant.isSpeaking = Boolean(payload?.isSpeaking) && !participant.isMuted;
        await room.save();
      }
      io.to(roomCode).emit('voice:speaking-update', {
        userId: socket.data.userId,
        isSpeaking: Boolean(payload?.isSpeaking),
      });
    });

    socket.on('voice:offer', (payload: { targetUserId: string; sdp: unknown }) => {
      const roomCode = socket.data.roomId;
      if (!roomCode || !payload?.targetUserId) return;
      emitToUserInRoom(io, roomCode, payload.targetUserId, 'voice:offer', {
        fromUserId: socket.data.userId,
        fromUsername: socket.data.username,
        fromAvatar: socket.data.avatar,
        sdp: payload.sdp,
      });
    });

    socket.on('voice:answer', (payload: { targetUserId: string; sdp: unknown }) => {
      const roomCode = socket.data.roomId;
      if (!roomCode || !payload?.targetUserId) return;
      emitToUserInRoom(io, roomCode, payload.targetUserId, 'voice:answer', {
        fromUserId: socket.data.userId,
        sdp: payload.sdp,
      });
    });

    socket.on('voice:ice-candidate', (payload: { targetUserId: string; candidate: unknown }) => {
      const roomCode = socket.data.roomId;
      if (!roomCode || !payload?.targetUserId) return;
      emitToUserInRoom(io, roomCode, payload.targetUserId, 'voice:ice-candidate', {
        fromUserId: socket.data.userId,
        candidate: payload.candidate,
      });
    });

    socket.on('disconnect', async () => {
      if (socket.data.roomId) {
        await handleLeaveRoom(io, socket, socket.data.roomId);
      }
    });
  });

  return io;
}

function formatVote(vote: InstanceType<typeof Vote>) {
  return {
    id: String(vote._id),
    type: vote.type,
    songTitle: vote.songTitle,
    initiatedBy: String(vote.initiatedBy),
    initiatedByName: vote.initiatedByName,
    yesCount: vote.yesVoters.length,
    noCount: vote.noVoters.length,
    yesVoters: vote.yesVoters.map(String),
    noVoters: vote.noVoters.map(String),
    eligibleCount: vote.eligibleCount,
    threshold: vote.threshold,
    status: vote.status,
  };
}

async function finalizeVotePassed(io: Server, roomCode: string, vote: InstanceType<typeof Vote>) {
  vote.status = 'passed';
  await vote.save();

  const room = await Room.findOne({ roomId: roomCode, isActive: true });
  if (room) {
    if (vote.type === 'remove' && vote.targetQueueItemId) {
      room.queue = room.queue.filter((q) => String(q._id) !== vote.targetQueueItemId);
      await room.save();
      const snapshot = await buildRoomSnapshot(roomCode);
      if (snapshot) {
        io.to(roomCode).emit('queue:update', { queue: snapshot.queue });
      }
    } else {
      const { song } = await advanceToNextSong(room);
      const snapshot = await buildRoomSnapshot(roomCode);
      io.to(roomCode).emit('player:sync', {
        currentSong: song,
        playbackPosition: 0,
        isPlaying: room.isPlaying,
        shuffle: room.shuffle,
        repeat: room.repeat,
        serverTimestamp: Date.now(),
      });
      if (snapshot) {
        io.to(roomCode).emit('queue:update', { queue: snapshot.queue });
      }
    }
  }

  io.to(roomCode).emit('vote:result', {
    ...formatVote(vote),
    outcome: 'passed',
    message: `Vote passed! "${vote.songTitle}" action executed.`,
  });
}

async function handleLeaveRoom(io: Server, socket: AuthedSocket, roomCode: string) {
  const remainingCount = unregisterUserSocket(roomCode, socket.data.userId, socket.id);
  await socket.leave(roomCode);
  socket.data.roomId = undefined;

  if (remainingCount > 0) {
    return;
  }

  const room = await Room.findOne({ roomId: roomCode });
  if (!room) return;

  const participant = room.participants.find((p) => String(p.userId) === socket.data.userId);
  if (participant) {
    const wasInVoice = participant.isInVoice;
    participant.isOnline = false;
    participant.isListening = false;
    participant.isInVoice = false;
    participant.isMuted = true;
    participant.isSpeaking = false;
    await room.save();

    if (wasInVoice) {
      io.to(roomCode).emit('voice:peer-left', { userId: socket.data.userId });
    }
    const snapshot = await buildRoomSnapshot(roomCode);
    if (snapshot) {
      io.to(roomCode).emit('room:participants', { participants: snapshot.participants });
      io.to(roomCode).emit('room:notification', {
        type: 'leave',
        message: `${socket.data.username} left the Jam`,
        timestamp: Date.now(),
      });
    }
  }
}
