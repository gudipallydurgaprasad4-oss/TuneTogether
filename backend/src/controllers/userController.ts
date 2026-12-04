import { Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { Song } from '../models/Song.js';
import { Room } from '../models/Room.js';
import { Upload } from '../models/Upload.js';
import { ListeningHistory } from '../models/ListeningHistory.js';
import { uploadFileToStorage } from '../services/storageService.js';

const updateProfileSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may contain letters, numbers, _, ., -')
    .optional(),
});

export async function getProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  const user = await User.findById(req.userId)
    .select('-passwordHash -resetPasswordToken -resetPasswordExpires')
    .populate('favourites')
    .populate('recentlyPlayed.songId');

  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const [createdRooms, uploads] = await Promise.all([
    Room.find({ hostId: user._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .select('roomId name visibility isActive participants createdAt'),
    Upload.find({ userId: user._id, moderationStatus: { $ne: 'removed' } })
      .sort({ createdAt: -1 })
      .populate('songId'),
  ]);

  res.json({
    user: {
      id: String(user._id),
      username: user.username,
      email: user.email,
      avatar: user.avatar,
      role: user.role,
      totalListeningSeconds: user.totalListeningSeconds,
      favourites: user.favourites,
      recentlyPlayed: user.recentlyPlayed
        .filter((item) => item.songId)
        .slice(0, 20),
      createdAt: user.createdAt,
    },
    createdRooms,
    uploads,
  });
}

export async function updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = updateProfileSchema.parse(req.body);
  const user = await User.findById(req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  if (parsed.username && parsed.username !== user.username) {
    const taken = await User.findOne({ username: parsed.username, _id: { $ne: user._id } });
    if (taken) {
      res.status(409).json({ error: 'That username is already taken' });
      return;
    }
    user.username = parsed.username;
  }

  if (req.file) {
    const stored = await uploadFileToStorage(
      req.file.buffer,
      'avatars',
      req.file.originalname,
      req.file.mimetype
    );
    user.avatar = stored.url;
  }

  await user.save();

  res.json({
    user: {
      id: String(user._id),
      username: user.username,
      email: user.email,
      avatar: user.avatar,
      role: user.role,
      totalListeningSeconds: user.totalListeningSeconds,
      favourites: user.favourites.map(String),
    },
  });
}

export async function toggleFavourite(req: AuthenticatedRequest, res: Response): Promise<void> {
  const { songId } = req.params;
  const song = await Song.findById(songId);
  if (!song || song.status === 'removed') {
    res.status(404).json({ error: 'Song not found' });
    return;
  }

  const user = await User.findById(req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const exists = user.favourites.some((id) => String(id) === String(song._id));
  if (exists) {
    user.favourites = user.favourites.filter((id) => String(id) !== String(song._id));
  } else {
    user.favourites.unshift(song._id as typeof user.favourites[number]);
  }
  await user.save();

  res.json({
    isFavourite: !exists,
    favourites: user.favourites.map(String),
  });
}

export async function recordListening(req: AuthenticatedRequest, res: Response): Promise<void> {
  const schema = z.object({
    songId: z.string().min(1),
    durationSeconds: z.number().min(1).max(3600).default(10),
    roomId: z.string().optional(),
  });
  const parsed = schema.parse(req.body);

  const song = await Song.findById(parsed.songId);
  if (!song) {
    res.status(404).json({ error: 'Song not found' });
    return;
  }

  const user = await User.findById(req.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  user.totalListeningSeconds += Math.round(parsed.durationSeconds);
  user.recentlyPlayed = [
    { songId: song._id as typeof user.favourites[number], playedAt: new Date() },
    ...user.recentlyPlayed.filter((item) => String(item.songId) !== String(song._id)),
  ].slice(0, 30);

  await Promise.all([
    user.save(),
    Song.updateOne({ _id: song._id }, { $inc: { playCount: 1 } }),
    ListeningHistory.create({
      userId: user._id,
      roomId: parsed.roomId?.toUpperCase(),
      songId: song._id,
      duration: Math.round(parsed.durationSeconds),
    }),
  ]);

  res.json({ totalListeningSeconds: user.totalListeningSeconds });
}
