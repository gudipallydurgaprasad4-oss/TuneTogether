import mongoose, { Schema, Document } from 'mongoose';

export interface IMessage extends Document {
  roomId: string;
  senderId?: mongoose.Types.ObjectId;
  senderName: string;
  senderAvatar: string;
  message: string;
  type: 'chat' | 'system';
  timestamp: Date;
}

const MessageSchema = new Schema<IMessage>({
  roomId: { type: String, required: true, uppercase: true, index: true },
  senderId: { type: Schema.Types.ObjectId, ref: 'User' },
  senderName: { type: String, required: true },
  senderAvatar: { type: String, default: '' },
  message: { type: String, required: true, maxlength: 1000 },
  type: { type: String, enum: ['chat', 'system'], default: 'chat' },
  timestamp: { type: Date, default: Date.now, index: true },
});

MessageSchema.index({ roomId: 1, timestamp: -1 });

export const Message = mongoose.model<IMessage>('Message', MessageSchema);
