import mongoose, { Schema, Document } from 'mongoose';

export interface IQueueItem {
  _id?: mongoose.Types.ObjectId;
  songId: mongoose.Types.ObjectId;
  addedBy: mongoose.Types.ObjectId;
  addedByName: string;
  addedAt: Date;
}

export interface IRoomParticipant {
  userId: mongoose.Types.ObjectId;
  username: string;
  avatar: string;
  isOnline: boolean;
  isListening: boolean;
  isInVoice: boolean;
  isMuted: boolean;
  isSpeaking: boolean;
  joinedAt: Date;
}

export interface IRoomStats {
  totalListeningSeconds: number;
  songsPlayedCount: number;
  reactionsCount: number;
  songPlayCounts: Map<string, number>;
  participantActivity: Map<string, number>;
}

export interface IRoom extends Document {
  roomId: string;
  name: string;
  description: string;
  hostId: mongoose.Types.ObjectId;
  visibility: 'public' | 'private';
  passwordHash?: string;
  maxParticipants: number;
  participants: IRoomParticipant[];
  kickedUserIds: mongoose.Types.ObjectId[];
  currentSongId?: mongoose.Types.ObjectId;
  playbackPosition: number;
  isPlaying: boolean;
  lastSyncAt: Date;
  shuffle: boolean;
  repeat: 'off' | 'one' | 'all';
  queue: IQueueItem[];
  isActive: boolean;
  endedAt?: Date;
  stats: IRoomStats;
  createdAt: Date;
  updatedAt: Date;
}

const QueueItemSchema = new Schema<IQueueItem>(
  {
    songId: { type: Schema.Types.ObjectId, ref: 'Song', required: true },
    addedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    addedByName: { type: String, required: true },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const RoomParticipantSchema = new Schema<IRoomParticipant>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    username: { type: String, required: true },
    avatar: { type: String, default: '' },
    isOnline: { type: Boolean, default: true },
    isListening: { type: Boolean, default: false },
    isInVoice: { type: Boolean, default: false },
    isMuted: { type: Boolean, default: true },
    isSpeaking: { type: Boolean, default: false },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const RoomSchema = new Schema<IRoom>(
  {
    roomId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    description: {
      type: String,
      default: '',
      maxlength: 240,
    },
    hostId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    visibility: {
      type: String,
      enum: ['public', 'private'],
      default: 'public',
      index: true,
    },
    passwordHash: {
      type: String,
    },
    maxParticipants: {
      type: Number,
      default: 20,
      min: 2,
      max: 100,
    },
    participants: [RoomParticipantSchema],
    kickedUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    currentSongId: {
      type: Schema.Types.ObjectId,
      ref: 'Song',
    },
    playbackPosition: {
      type: Number,
      default: 0,
      min: 0,
    },
    isPlaying: {
      type: Boolean,
      default: false,
    },
    lastSyncAt: {
      type: Date,
      default: Date.now,
    },
    shuffle: {
      type: Boolean,
      default: false,
    },
    repeat: {
      type: String,
      enum: ['off', 'one', 'all'],
      default: 'off',
    },
    queue: [QueueItemSchema],
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    endedAt: {
      type: Date,
    },
    stats: {
      totalListeningSeconds: { type: Number, default: 0 },
      songsPlayedCount: { type: Number, default: 0 },
      reactionsCount: { type: Number, default: 0 },
      songPlayCounts: { type: Map, of: Number, default: () => new Map() },
      participantActivity: { type: Map, of: Number, default: () => new Map() },
    },
  },
  { timestamps: true }
);

export const Room = mongoose.model<IRoom>('Room', RoomSchema);
