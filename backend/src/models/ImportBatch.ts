import { model, Schema, type Types } from 'mongoose';
import { IMPORT_BATCH_RETENTION_SECONDS } from '../config/noteLimits';

export interface ImportBatchDocument {
  user: Types.ObjectId;
  batchId: string;
  noteCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const importBatchSchema = new Schema<ImportBatchDocument>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    batchId: { type: String, required: true, trim: true, maxlength: 128 },
    noteCount: { type: Number, required: true, min: 0 },
  },
  { timestamps: true },
);

importBatchSchema.index({ user: 1, batchId: 1 }, { unique: true });
importBatchSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: IMPORT_BATCH_RETENTION_SECONDS },
);

export default model<ImportBatchDocument>('ImportBatch', importBatchSchema);
