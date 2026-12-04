import multer from 'multer';
import path from 'path';
import { env } from '../config/env.js';

const AUDIO_MIME_TYPES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/ogg',
  'audio/aac',
  'audio/mp4',
  'audio/x-m4a',
  'audio/flac',
  'audio/webm',
]);

const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.ogg', '.aac', '.m4a', '.flac', '.webm']);

const IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

export const uploadAudioAndArtwork = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.max(env.maxAudioSizeMb, env.maxImageSizeMb) * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'audio') {
      if (AUDIO_MIME_TYPES.has(file.mimetype) && AUDIO_EXTENSIONS.has(ext)) {
        cb(null, true);
      } else {
        cb(new Error('Unsupported audio format. Allowed: MP3, WAV, OGG, M4A, AAC, FLAC, WebM'));
      }
      return;
    }

    if (file.fieldname === 'artwork' || file.fieldname === 'avatar') {
      if (IMAGE_MIME_TYPES.has(file.mimetype) && IMAGE_EXTENSIONS.has(ext)) {
        cb(null, true);
      } else {
        cb(new Error('Unsupported image format. Allowed: JPG, PNG, WebP, GIF'));
      }
      return;
    }

    cb(new Error('Unsupported upload field'));
  },
});

export const uploadAvatarMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.maxImageSizeMb * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (IMAGE_MIME_TYPES.has(file.mimetype) && IMAGE_EXTENSIONS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported image format. Allowed: JPG, PNG, WebP, GIF'));
    }
  },
});
