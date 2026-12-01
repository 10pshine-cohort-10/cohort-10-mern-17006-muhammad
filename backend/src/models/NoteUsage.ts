import { model, Schema } from 'mongoose';

export interface NoteUsageDocument {
  scope: string;
  noteCount: number;
  contentBytes: number;
  createdAt: Date;
  updatedAt: Date;
}

const noteUsageSchema = new Schema<NoteUsageDocument>(
  {
    scope: { type: String, required: true },
    noteCount: { type: Number, required: true, min: 0, default: 0 },
    contentBytes: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true },
);

noteUsageSchema.index({ scope: 1 }, { unique: true });

export default model<NoteUsageDocument>('NoteUsage', noteUsageSchema);
