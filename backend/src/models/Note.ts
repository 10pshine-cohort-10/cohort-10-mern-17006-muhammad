import { model, Schema, type Types } from 'mongoose';

export interface NoteDocument {
  user: Types.ObjectId;
  title: string;
  content: string;
  version: number;
  importBatchId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const noteSchema = new Schema<NoteDocument>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    content: { type: String, default: '' },
    version: { type: Number, default: 0, min: 0 },
    importBatchId: { type: String, trim: true, maxlength: 128 },
  },
  { timestamps: true, autoIndex: false },
);

noteSchema.index({ user: 1, updatedAt: -1 });
noteSchema.index(
  { user: 1, importBatchId: 1 },
  { name: 'note_user_import_batch_lookup', sparse: true },
);

export default model<NoteDocument>('Note', noteSchema);
