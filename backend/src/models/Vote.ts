import mongoose, { Schema, Document } from 'mongoose';

export interface IVote extends Document {
  roomId: string;
  type: 'skip' | 'next' | 'remove';
  songId?: mongoose.Types.ObjectId;
  songTitle: string;
  targetQueueItemId?: string;
  initiatedBy: mongoose.Types.ObjectId;
  initiatedByName: string;
  yesVoters: mongoose.Types.ObjectId[];
  noVoters: mongoose.Types.ObjectId[];
  eligibleCount: number;
  threshold: number;
  status: 'active' | 'passed' | 'rejected' | 'expired';
  createdAt: Date;
  updatedAt: Date;
}

const VoteSchema = new Schema<IVote>(
  {
    roomId: { type: String, required: true, uppercase: true, index: true },
    type: { type: String, enum: ['skip', 'next', 'remove'], required: true },
    songId: { type: Schema.Types.ObjectId, ref: 'Song' },
    songTitle: { type: String, required: true },
    targetQueueItemId: { type: String },
    initiatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    initiatedByName: { type: String, required: true },
    yesVoters: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    noVoters: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    eligibleCount: { type: Number, required: true, min: 1 },
    threshold: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      enum: ['active', 'passed', 'rejected', 'expired'],
      default: 'active',
      index: true,
    },
  },
  { timestamps: true }
);

export const Vote = mongoose.model<IVote>('Vote', VoteSchema);
