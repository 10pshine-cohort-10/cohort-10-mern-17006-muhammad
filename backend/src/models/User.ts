import { model, Schema } from 'mongoose';

export interface UserDocument {
  name: string;
  email: string;
  passwordHash: string;
  noteCount: number;
  noteContentBytes: number;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 255,
    },
    passwordHash: { type: String, required: true, select: false },
    noteCount: { type: Number, required: true, default: 0, min: 0 },
    noteContentBytes: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: true },
);

export default model<UserDocument>('User', userSchema);
