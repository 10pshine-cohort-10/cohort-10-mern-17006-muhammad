import mongoose from 'mongoose';
import type { Types } from 'mongoose';
import { EXPORT_CURSOR_BATCH_SIZE } from '../config/noteLimits';
import ImportBatch from '../models/ImportBatch';
import Note from '../models/Note';

export interface NoteRecord {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  title: string;
  content: string;
  version?: number;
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
  const filter: {
    user: string;
    $or?: Array<{ title: RegExp } | { content: RegExp }>;
  } = { user: String(userId) };
  if (typeof search === 'string' && search.length > 0) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ title: pattern }, { content: pattern }];
  }
  return Note.find(filter)
    .sort({ updatedAt: -1, _id: -1 })
    .skip(skip)
    .limit(limit)
    .lean<NoteRecord[]>();
}

export async function* findAllForExport(
  userId: string,
  signal?: AbortSignal,
): AsyncGenerator<NoteRecord> {
  const cursor = Note.find({ user: userId })
    .sort({ createdAt: 1, _id: 1 })
    .lean<NoteRecord>()
    .cursor({ batchSize: EXPORT_CURSOR_BATCH_SIZE, signal });

  try {
    for await (const note of cursor) {
      yield note;
    }
  } finally {
    await cursor.close();
  }
}

export async function findById(
  id: string,
  userId: string,
): Promise<NoteRecord | null> {
  return Note.findOne({ _id: String(id), user: String(userId) }).lean<NoteRecord>();
}

export async function create(input: {
  userId: string;
  title: string;
  content: string;
}): Promise<NoteRecord> {
  const note = await Note.create({
    user: input.userId,
    title: input.title,
    content: input.content,
  });
  return note.toObject();
}

export async function createMany(
  userId: string,
  notes: Array<{ title: string; content: string }>,
  importBatchId?: string,
  signal?: AbortSignal,
): Promise<number> {
  signal?.throwIfAborted();
  try {
    const session = await mongoose.startSession();
    try {
      return await session.withTransaction(async () => {
        signal?.throwIfAborted();
        if (importBatchId) {
          const existingBatch = await ImportBatch.findOne({
            user: userId,
            batchId: importBatchId,
          }).session(session);
          signal?.throwIfAborted();
          if (existingBatch) {
            return existingBatch.noteCount;
          }

          const legacyCount = await Note.countDocuments(
            { user: userId, importBatchId },
            { session },
          );
          signal?.throwIfAborted();
          if (legacyCount > 0) {
            await new ImportBatch({
              user: userId,
              batchId: importBatchId,
              noteCount: legacyCount,
            }).save({ session });
            return legacyCount;
          }

          await new ImportBatch({
            user: userId,
            batchId: importBatchId,
            noteCount: notes.length,
          }).save({ session });
        }

        const docs = await Note.insertMany(
          notes.map((note) => ({
            ...note,
            user: userId,
            ...(importBatchId ? { importBatchId } : {}),
          })),
          { session },
        );
        signal?.throwIfAborted();
        return docs.length;
      });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    if (signal?.aborted) {
      throw error;
    }
    if (
      importBatchId &&
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    ) {
      const existingBatch = await ImportBatch.findOne({
        user: userId,
        batchId: importBatchId,
      }).lean();
      if (existingBatch) {
        return existingBatch.noteCount;
      }
    }
    throw error;
  }
}

export async function update(
  id: string,
  userId: string,
  input: { title: string; content: string; expectedVersion?: number },
): Promise<NoteRecord | null> {
  const filter: Record<string, unknown> = { _id: String(id), user: String(userId) };
  if (input.expectedVersion !== undefined) {
    if (input.expectedVersion === 0) {
      filter.$or = [{ version: 0 }, { version: { $exists: false } }];
    } else {
      filter.version = input.expectedVersion;
    }
  }
  return Note.findOneAndUpdate(
    filter,
    {
      $set: { title: String(input.title), content: String(input.content) },
      $inc: { version: 1 },
    },
    { new: true, runValidators: true },
  ).lean<NoteRecord>();
}

export async function remove(id: string, userId: string): Promise<number> {
  const result = await Note.deleteOne({ _id: String(id), user: String(userId) });
  return result.deletedCount;
}
