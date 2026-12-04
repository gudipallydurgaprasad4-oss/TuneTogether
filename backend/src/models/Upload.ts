import mongoose, { Schema, Document } from 'mongoose';
import { GENRES, LANGUAGES, SongGenre, SongLanguage } from './Song.js';

export interface IUpload extends Document {
  userId: mongoose.Types.ObjectId;
  songId: mongoose.Types.ObjectId;
  title: string;
  artist: string;
  album: string;
  language: SongLanguage;
  genre: SongGenre;
  duration: number;
  audioUrl: string;
  storageKey: string;
  artworkUrl: string;
  mimeType: string;
  fileSize: number;
  rightsConfirmed: boolean;
  moderationStatus: 'approved' | 'flagged' | 'removed';
  createdAt: Date;
  updatedAt: Date;
}

const UploadSchema = new Schema<IUpload>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    songId: { type: Schema.Types.ObjectId, ref: 'Song', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    artist: { type: String, required: true, trim: true, maxlength: 100 },
    album: { type: String, default: 'User Upload', trim: true, maxlength: 120 },
    language: { type: String, enum: LANGUAGES, required: true },
    genre: { type: String, enum: GENRES, required: true },
    duration: { type: Number, default: 30, min: 1 },
    audioUrl: { type: String, required: true },
    storageKey: { type: String, required: true },
    artworkUrl: { type: String, default: '' },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    rightsConfirmed: { type: Boolean, required: true, default: false },
    moderationStatus: {
      type: String,
      enum: ['approved', 'flagged', 'removed'],
      default: 'approved',
      index: true,
    },
  },
  { timestamps: true }
);

export const Upload = mongoose.model<IUpload>('Upload', UploadSchema);
