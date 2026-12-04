import mongoose, { Schema, Document } from 'mongoose';

export interface IListeningHistory extends Document {
  userId: mongoose.Types.ObjectId;
  roomId?: string;
  songId: mongoose.Types.ObjectId;
  duration: number;
  timestamp: Date;
}

const ListeningHistorySchema = new Schema<IListeningHistory>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  roomId: { type: String, uppercase: true, index: true },
  songId: { type: Schema.Types.ObjectId, ref: 'Song', required: true, index: true },
  duration: { type: Number, required: true, min: 0 },
  timestamp: { type: Date, default: Date.now, index: true },
});

export const ListeningHistory = mongoose.model<IListeningHistory>(
  'ListeningHistory',
  ListeningHistorySchema
);
