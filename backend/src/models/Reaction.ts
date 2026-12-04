import mongoose, { Schema, Document } from 'mongoose';

export const ALLOWED_EMOJIS = ['❤️', '🔥', '😂', '😍', '👏', '🎶'] as const;

export interface IReaction extends Document {
  roomId: string;
  userId: mongoose.Types.ObjectId;
  username: string;
  songId?: mongoose.Types.ObjectId;
  emoji: string;
  timestamp: Date;
}

const ReactionSchema = new Schema<IReaction>({
  roomId: { type: String, required: true, uppercase: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  username: { type: String, required: true },
  songId: { type: Schema.Types.ObjectId, ref: 'Song' },
  emoji: { type: String, required: true },
  timestamp: { type: Date, default: Date.now, index: true },
});

ReactionSchema.index({ roomId: 1, timestamp: -1 });

export const Reaction = mongoose.model<IReaction>('Reaction', ReactionSchema);
