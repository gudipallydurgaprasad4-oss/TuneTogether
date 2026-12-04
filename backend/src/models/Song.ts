import mongoose, { Schema, Document } from 'mongoose';

export const LANGUAGES = ['Telugu', 'Hindi', 'English'] as const;
export const GENRES = ['Romantic', 'Item / Party', 'Action', 'Drama', 'Other'] as const;

export type SongLanguage = (typeof LANGUAGES)[number];
export type SongGenre = (typeof GENRES)[number];
export type SongSourceType = 'demo' | 'licensed' | 'placeholder' | 'upload';

export interface ISong extends Document {
  title: string;
  artist: string;
  album: string;
  language: SongLanguage;
  genre: SongGenre;
  duration: number;
  artworkUrl: string;
  audioUrl: string;
  licenseInformation: string;
  sourceType: SongSourceType;
  isTrending: boolean;
  playCount: number;
  uploadedBy?: mongoose.Types.ObjectId;
  status: 'active' | 'flagged' | 'removed';
  createdAt: Date;
  updatedAt: Date;
}

const SongSchema = new Schema<ISong>(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    artist: { type: String, required: true, trim: true, maxlength: 100 },
    album: { type: String, default: 'TuneTogether Collection', trim: true, maxlength: 120 },
    language: { type: String, enum: LANGUAGES, required: true, index: true },
    genre: { type: String, enum: GENRES, required: true, index: true },
    duration: { type: Number, required: true, min: 1, default: 28 },
    artworkUrl: { type: String, default: '' },
    audioUrl: { type: String, default: '' },
    licenseInformation: {
      type: String,
      default: 'Original TuneTogether Demo (CC0)',
    },
    sourceType: {
      type: String,
      enum: ['demo', 'licensed', 'placeholder', 'upload'],
      default: 'demo',
      index: true,
    },
    isTrending: { type: Boolean, default: false, index: true },
    playCount: { type: Number, default: 0, min: 0 },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    status: {
      type: String,
      enum: ['active', 'flagged', 'removed'],
      default: 'active',
      index: true,
    },
  },
  { timestamps: true }
);

SongSchema.index(
  { title: 'text', artist: 'text', album: 'text', language: 'text', genre: 'text' },
  { default_language: 'english', language_override: 'textSearchLanguage' }
);
SongSchema.index({ language: 1, genre: 1, status: 1 });

export const Song = mongoose.model<ISong>('Song', SongSchema);
