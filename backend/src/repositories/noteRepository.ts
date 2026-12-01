import mongoose from 'mongoose';
import Note from '../models/Note';
import type { Types } from 'mongoose';

export interface NoteRecord {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  title: string;
  content: string;
  createdAt: Date;
  updatedAt: Date;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function findAllByUser(
  userId: string,
  search?: string,
  limit = 100,
  skip = 0,
): Promise<NoteRecord[]> {
  const filter: Record<string, unknown> = { user: userId };
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: pattern }, { content: pattern }];
  }
  return Note.find(filter)
    .sort({ updatedAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean<NoteRecord[]>();
}

export async function findById(
  id: string,
  userId: string,
): Promise<NoteRecord | null> {
  return Note.findOne({ _id: id, user: userId }).lean<NoteRecord>();
}

export async function create(input: {
  userId: string;
  title: string;
  content: string;
}): Promise<NoteRecord> {
  try {
    const note = await Note.create({
      user: input.userId,
      title: input.title,
      content: input.content,
    });
    return note.toObject();
  } catch (error) {
    throw error;
  }
}

export async function createMany(
  userId: string,
  notes: Array<{ title: string; content: string }>,
  importBatchId?: string,
): Promise<number> {
  try {
    const session = await mongoose.startSession();
    try {
      return await session.withTransaction(async () => {
        if (importBatchId) {
          const count = await Note.countDocuments(
            { user: userId, importBatchId },
            { session },
          );
          if (count > 0) {
            return count;
          }
        }

        const docs = await Note.insertMany(
          notes.map((note) => ({
            ...note,
            user: userId,
            ...(importBatchId ? { importBatchId } : {}),
          })),
          { session },
        );
        return docs.length;
      });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    throw error;
  }
}

export async function update(
  id: string,
  userId: string,
  input: { title: string; content: string },
): Promise<NoteRecord | null> {
  return Note.findOneAndUpdate(
    { _id: id, user: userId },
    { title: input.title, content: input.content },
    { new: true, runValidators: true },
  ).lean<NoteRecord>();
}

export async function remove(
  id: string,
  userId: string,
): Promise<number> {
  try {
    const result = await Note.deleteOne({ _id: id, user: userId });
    return result.deletedCount;
  } catch (error) {
    throw error;
  }
}
