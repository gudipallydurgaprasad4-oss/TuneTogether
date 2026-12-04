import { Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { GENRES, LANGUAGES, Song } from '../models/Song.js';
import { User } from '../models/User.js';
import { Room } from '../models/Room.js';
import { Upload } from '../models/Upload.js';
import { Report } from '../models/Report.js';
import { deleteFileFromStorage, uploadFileToStorage } from '../services/storageService.js';
import { generateCoverDataUri } from '../utils/artworkGenerator.js';

const createSongSchema = z.object({
  title: z.string().trim().min(1).max(120),
  artist: z.string().trim().min(1).max(100),
  album: z.string().trim().max(120).optional().default('TuneTogether Licensed'),
  language: z.enum(LANGUAGES),
  genre: z.enum(GENRES),
  duration: z.coerce.number().min(1).max(3600).default(180),
  audioUrl: z.string().trim().optional().default(''),
  licenseInformation: z.string().trim().min(3).max(240),
  sourceType: z.enum(['demo', 'licensed', 'placeholder']).default('licensed'),
  isTrending: z.union([z.boolean(), z.literal('true'), z.literal('false')]).optional(),
});

export async function getAdminOverview(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const [usersCount, activeRoomsCount, songsCount, playableSongsCount, uploadsCount, openReportsCount] =
    await Promise.all([
      User.countDocuments(),
      Room.countDocuments({ isActive: true }),
      Song.countDocuments({ status: 'active' }),
      Song.countDocuments({ status: 'active', audioUrl: { $ne: '' } }),
      Upload.countDocuments({ moderationStatus: { $ne: 'removed' } }),
      Report.countDocuments({ status: 'open' }),
    ]);

  res.json({
    overview: {
      usersCount,
      activeRoomsCount,
      songsCount,
      playableSongsCount,
      uploadsCount,
      openReportsCount,
      languages: LANGUAGES,
      genres: GENRES,
    },
  });
}

export async function adminCreateSong(req: AuthenticatedRequest, res: Response): Promise<void> {
  const parsed = createSongSchema.parse(req.body);
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  const audioFile = files?.audio?.[0];
  const artworkFile = files?.artwork?.[0];

  let audioUrl = parsed.audioUrl;
  if (audioFile) {
    const stored = await uploadFileToStorage(
      audioFile.buffer,
      'audio',
      audioFile.originalname,
      audioFile.mimetype
    );
    audioUrl = stored.url;
  }

  let artworkUrl = generateCoverDataUri(parsed.title, parsed.language, parsed.genre, 11);
  if (artworkFile) {
    const artStored = await uploadFileToStorage(
      artworkFile.buffer,
      'artwork',
      artworkFile.originalname,
      artworkFile.mimetype
    );
    artworkUrl = artStored.url;
  }

  const song = await Song.create({
    title: parsed.title,
    artist: parsed.artist,
    album: parsed.album,
    language: parsed.language,
    genre: parsed.genre,
    duration: parsed.duration,
    audioUrl,
    artworkUrl,
    licenseInformation: parsed.licenseInformation,
    sourceType: audioUrl ? parsed.sourceType : 'placeholder',
    isTrending: parsed.isTrending === true || parsed.isTrending === 'true',
    status: 'active',
  });

  res.status(201).json({ song });
}

export async function adminUpdateSong(req: AuthenticatedRequest, res: Response): Promise<void> {
  const song = await Song.findById(req.params.id);
  if (!song) {
    res.status(404).json({ error: 'Song not found' });
    return;
  }

  const updateSchema = z.object({
    title: z.string().trim().min(1).max(120).optional(),
    artist: z.string().trim().min(1).max(100).optional(),
    album: z.string().trim().max(120).optional(),
    language: z.enum(LANGUAGES).optional(),
    genre: z.enum(GENRES).optional(),
    duration: z.coerce.number().min(1).max(3600).optional(),
    audioUrl: z.string().trim().optional(),
    licenseInformation: z.string().trim().optional(),
    sourceType: z.enum(['demo', 'licensed', 'placeholder', 'upload']).optional(),
    isTrending: z.boolean().optional(),
    status: z.enum(['active', 'flagged', 'removed']).optional(),
  });

  const parsed = updateSchema.parse(req.body);
  Object.assign(song, parsed);
  await song.save();
  res.json({ song });
}

export async function adminDeleteSong(req: AuthenticatedRequest, res: Response): Promise<void> {
  const song = await Song.findByIdAndUpdate(
    req.params.id,
    { status: 'removed' },
    { new: true }
  );
  if (!song) {
    res.status(404).json({ error: 'Song not found' });
    return;
  }
  res.json({ message: 'Song removed from catalogue' });
}

export async function adminListUsers(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const users = await User.find()
    .sort({ createdAt: -1 })
    .limit(100)
    .select('username email role avatar totalListeningSeconds createdAt');
  res.json({ users });
}

export async function adminListRooms(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const rooms = await Room.find()
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('hostId', 'username email')
    .populate('currentSongId', 'title artist');
  res.json({ rooms });
}

export async function adminListUploads(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const uploads = await Upload.find()
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('userId', 'username email')
    .populate('songId', 'title artist status');
  res.json({ uploads });
}

export async function adminModerateUpload(req: AuthenticatedRequest, res: Response): Promise<void> {
  const schema = z.object({
    moderationStatus: z.enum(['approved', 'flagged', 'removed']),
  });
  const { moderationStatus } = schema.parse(req.body);

  const uploadDoc = await Upload.findById(req.params.id);
  if (!uploadDoc) {
    res.status(404).json({ error: 'Upload not found' });
    return;
  }

  uploadDoc.moderationStatus = moderationStatus;
  await uploadDoc.save();

  const songStatus = moderationStatus === 'approved' ? 'active' : moderationStatus;
  await Song.updateOne({ _id: uploadDoc.songId }, { status: songStatus });

  if (moderationStatus === 'removed') {
    await deleteFileFromStorage(uploadDoc.storageKey);
  }

  res.json({ upload: uploadDoc });
}

export async function adminListReports(_req: AuthenticatedRequest, res: Response): Promise<void> {
  const reports = await Report.find()
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('reporterId', 'username email');
  res.json({ reports });
}

export async function adminUpdateReport(req: AuthenticatedRequest, res: Response): Promise<void> {
  const schema = z.object({
    status: z.enum(['open', 'reviewed', 'resolved', 'dismissed']),
  });
  const { status } = schema.parse(req.body);
  const report = await Report.findByIdAndUpdate(
    req.params.id,
    { status, reviewedBy: req.userId },
    { new: true }
  );
  if (!report) {
    res.status(404).json({ error: 'Report not found' });
    return;
  }
  res.json({ report });
}
