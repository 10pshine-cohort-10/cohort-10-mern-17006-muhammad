import { Buffer } from 'node:buffer';
import mongoose from 'mongoose';
import ImportBatch from '../models/ImportBatch';
import Note from '../models/Note';
import NoteUsage from '../models/NoteUsage';
import User from '../models/User';
import {
  EXPORT_CURSOR_BATCH_SIZE,
  MAX_GLOBAL_NOTE_CONTENT_BYTES,
  MAX_GLOBAL_NOTES,
  MAX_NOTE_CONTENT_BYTES_PER_USER,
  MAX_NOTES_PER_USER,
} from '../config/noteLimits';
import AppError from '../utils/AppError';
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
  return Note.findOne({ _id: id, user: userId }).lean<NoteRecord>();
}

export async function create(input: {
  userId: string;
  title: string;
  content: string;
}): Promise<NoteRecord> {
  try {
    const session = await mongoose.startSession();
    try {
      return await session.withTransaction(async () => {
        await updateUsage(
          session,
          input.userId,
          1,
          Buffer.byteLength(input.content, 'utf8'),
        );
        const note = new Note({
          user: input.userId,
          title: input.title,
          content: input.content,
        });
        await note.save({ session });
        return note.toObject();
      });
    } finally {
      await session.endSession();
    }
  } catch (error) {
    throw error;
  }
}

async function updateUsage(
  session: mongoose.ClientSession,
  userId: string,
  noteCountDelta: number,
  contentBytesDelta: number,
  signal?: AbortSignal,
): Promise<void> {
  const userFilter: Record<string, unknown> = { _id: userId };
  if (noteCountDelta > 0) {
    userFilter.noteCount = { $lte: MAX_NOTES_PER_USER - noteCountDelta };
  }
  if (contentBytesDelta > 0) {
    userFilter.noteContentBytes = {
      $lte: MAX_NOTE_CONTENT_BYTES_PER_USER - contentBytesDelta,
    };
  }

  const userUpdate = await User.updateOne(
    userFilter,
    [
      {
        $set: {
          noteCount: {
            $max: [0, { $add: [{ $ifNull: ['$noteCount', 0] }, noteCountDelta] }],
          },
          noteContentBytes: {
            $max: [
              0,
              { $add: [{ $ifNull: ['$noteContentBytes', 0] }, contentBytesDelta] },
            ],
          },
        },
      },
    ],
    { session, timestamps: false, updatePipeline: true },
  );
  signal?.throwIfAborted();
  if (userUpdate.matchedCount !== 1) {
    throw new AppError('Per-user note storage quota exceeded', 422);
  }

  const globalFilter: Record<string, unknown> = { scope: 'global' };
  if (noteCountDelta > 0) {
    globalFilter.noteCount = {
      $lte: MAX_GLOBAL_NOTES - noteCountDelta,
    };
  }
  if (contentBytesDelta > 0) {
    globalFilter.contentBytes = {
      $lte: MAX_GLOBAL_NOTE_CONTENT_BYTES - contentBytesDelta,
    };
  }

  const globalUpdate = await NoteUsage.updateOne(
    globalFilter,
    [
      {
        $set: {
          noteCount: {
            $max: [0, { $add: [{ $ifNull: ['$noteCount', 0] }, noteCountDelta] }],
          },
          contentBytes: {
            $max: [
              0,
              { $add: [{ $ifNull: ['$contentBytes', 0] }, contentBytesDelta] },
            ],
          },
        },
      },
    ],
    { session, timestamps: false, updatePipeline: true },
  );
  signal?.throwIfAborted();
  if (
    globalUpdate.matchedCount !== 1 &&
    (noteCountDelta > 0 || contentBytesDelta > 0)
  ) {
    throw new AppError('Shared note storage budget exceeded', 422);
  }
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
            signal?.throwIfAborted();
            return legacyCount;
          }

          await updateUsage(
            session,
            userId,
            notes.length,
            notes.reduce(
              (total, note) =>
                total + Buffer.byteLength(note.content, 'utf8'),
              0,
            ),
            signal,
          );
          await new ImportBatch({
            user: userId,
            batchId: importBatchId,
            noteCount: notes.length,
          }).save({ session });
          signal?.throwIfAborted();
        } else {
          await updateUsage(
            session,
            userId,
            notes.length,
            notes.reduce(
              (total, note) =>
                total + Buffer.byteLength(note.content, 'utf8'),
              0,
            ),
            signal,
          );
          signal?.throwIfAborted();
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
  input: { title: string; content: string },
): Promise<NoteRecord | null> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      const note = await Note.findOne({ _id: id, user: userId }).session(session);
      if (!note) {
        return null;
      }

      const contentBytesDelta =
        Buffer.byteLength(input.content, 'utf8') -
        Buffer.byteLength(note.content, 'utf8');
      await updateUsage(session, userId, 0, contentBytesDelta);

      note.title = input.title;
      note.content = input.content;
      await note.save({ session, validateBeforeSave: true });
      return note.toObject();
    });
  } finally {
    await session.endSession();
  }
}

export async function remove(
  id: string,
  userId: string,
): Promise<number> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(async () => {
      const note = await Note.findOne({ _id: id, user: userId }).session(session);
      if (!note) {
        return 0;
      }

      await updateUsage(
        session,
        userId,
        -1,
        -Buffer.byteLength(note.content, 'utf8'),
      );
      await Note.deleteOne({ _id: note._id, user: userId }, { session });
      return 1;
    });
  } finally {
    await session.endSession();
  }
}
