import mongoose, { Schema, Document } from 'mongoose';

export interface IRecentlyPlayed {
  songId: mongoose.Types.ObjectId;
  playedAt: Date;
}

export interface IUser extends Document {
  username: string;
  email: string;
  passwordHash: string;
  avatar: string;
  role: 'user' | 'admin';
  favourites: mongoose.Types.ObjectId[];
  recentlyPlayed: IRecentlyPlayed[];
  totalListeningSeconds: number;
  resetPasswordToken?: string;
  resetPasswordExpires?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 30,
      unique: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    avatar: {
      type: String,
      default: '',
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    favourites: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Song',
      },
    ],
    recentlyPlayed: [
      {
        songId: { type: Schema.Types.ObjectId, ref: 'Song', required: true },
        playedAt: { type: Date, default: Date.now },
      },
    ],
    totalListeningSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    resetPasswordToken: {
      type: String,
    },
    resetPasswordExpires: {
      type: Date,
    },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', UserSchema);
