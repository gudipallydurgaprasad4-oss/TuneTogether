import { Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { GENRES, LANGUAGES, Song } from '../models/Song.js';
import { Upload } from '../models/Upload.js';
import { deleteFileFromStorage, uploadFileToStorage } from '../services/storageService.js';
import { generateCoverDataUri } from '../utils/artworkGenerator.js';
import { env } from '../config/env.js';

const uploadMetaSchema = z.object({
  title: z.string().trim().min(1, 'Song title is required').max(120),
  artist: z.string().trim().min(1, 'Artist name is required').max(100),
  album: z.string().trim().max(120).optional(),
  language: z.enum(LANGUAGES),
  genre: z.enum(GENRES),
  duration: z.coerce.number().min(1).max(3600).default(180),
  rightsConfirmed: z.union([z.literal('true'), z.literal(true)]),
});

export async function listMyUploads(req: AuthenticatedRequest, res: Response): Promise<void> {
  const uploads = await Upload.find({
    userId: req.userId,
    moderationStatus: { $ne: 'removed' },
  })
    .sort({ createdAt: -1 })
    .populate('songId');

  res.json({ uploads });
}

export async function createUpload(req: AuthenticatedRequest, res: Response): Promise<void> {
  const files = req.files as Record<string, Express.Multer.File[]> | undefined;
  const audioFile = files?.audio?.[0];
  const artworkFile = files?.artwork?.[0];

  if (!audioFile) {
    res.status(400).json({ error: 'Audio file is required' });
    return;
  }

  if (audioFile.size > env.maxAudioSizeMb * 1024 * 1024) {
    res.status(400).json({ error: `Audio file must be <= ${env.maxAudioSizeMb}MB` });
    return;
  }

  if (artworkFile && artworkFile.size > env.maxImageSizeMb * 1024 * 1024) {
    res.status(400).json({ error: `Artwork image must be <= ${env.maxImageSizeMb}MB` });
    return;
  }

  const parsed = uploadMetaSchema.parse(req.body);

  const audioStored = await uploadFileToStorage(
    audioFile.buffer,
    'audio',
    audioFile.originalname,
    audioFile.mimetype
  );

  let artworkUrl = generateCoverDataUri(parsed.title, parsed.language, parsed.genre, 7);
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
    album: parsed.album || 'User Uploads',
    language: parsed.language,
    genre: parsed.genre,
    duration: Math.round(parsed.duration),
    artworkUrl,
    audioUrl: audioStored.url,
    licenseInformation: 'Uploader-confirmed rights to host & stream in TuneTogether',
    sourceType: 'upload',
    uploadedBy: req.user!._id,
    status: 'active',
  });

  const uploadDoc = await Upload.create({
    userId: req.user!._id,
    songId: song._id,
    title: parsed.title,
    artist: parsed.artist,
    album: parsed.album || 'User Uploads',
    language: parsed.language,
    genre: parsed.genre,
    duration: Math.round(parsed.duration),
    audioUrl: audioStored.url,
    storageKey: audioStored.storageKey,
    artworkUrl,
    mimeType: audioFile.mimetype,
    fileSize: audioFile.size,
    rightsConfirmed: true,
    moderationStatus: 'approved',
  });

  const populated = await uploadDoc.populate('songId');
  res.status(201).json({ upload: populated, song });
}

export async function deleteMyUpload(req: AuthenticatedRequest, res: Response): Promise<void> {
  const uploadDoc = await Upload.findById(req.params.id);
  if (!uploadDoc || uploadDoc.moderationStatus === 'removed') {
    res.status(404).json({ error: 'Upload not found' });
    return;
  }

  // Strictly enforce ownership: users cannot delete another user's upload
  if (String(uploadDoc.userId) !== String(req.userId) && req.user?.role !== 'admin') {
    res.status(403).json({ error: 'You do not have permission to delete this upload' });
    return;
  }

  await deleteFileFromStorage(uploadDoc.storageKey);
  uploadDoc.moderationStatus = 'removed';
  await uploadDoc.save();
  await Song.updateOne({ _id: uploadDoc.songId }, { status: 'removed' });

  res.json({ message: 'Upload deleted successfully' });
}
