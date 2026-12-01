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
): AsyncGenerator<NoteRecord> {
  const cursor = Note.find({ user: userId })
    .sort({ updatedAt: -1, _id: -1 })
    .lean<NoteRecord>()
    .cursor({ batchSize: EXPORT_CURSOR_BATCH_SIZE });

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
): Promise<void> {
  const userFilter: Record<string, unknown> = { _id: userId };
  if (noteCountDelta > 0) {
    userFilter.noteCount = { $lte: MAX_NOTES_PER_USER - noteCountDelta };
  } else if (noteCountDelta < 0) {
    userFilter.noteCount = { $gte: -noteCountDelta };
  }
  if (contentBytesDelta > 0) {
    userFilter.noteContentBytes = {
      $lte: MAX_NOTE_CONTENT_BYTES_PER_USER - contentBytesDelta,
    };
  } else if (contentBytesDelta < 0) {
    userFilter.noteContentBytes = { $gte: -contentBytesDelta };
  }

  const userUpdate = await User.updateOne(
    userFilter,
    {
      $inc: {
        noteCount: noteCountDelta,
        noteContentBytes: contentBytesDelta,
      },
    },
    { session, timestamps: false },
  );
  if (userUpdate.matchedCount !== 1) {
    throw new AppError('Per-user note storage quota exceeded', 422);
  }

  const globalFilter: Record<string, unknown> = { scope: 'global' };
  if (noteCountDelta > 0) {
    globalFilter.noteCount = {
      $lte: MAX_GLOBAL_NOTES - noteCountDelta,
    };
  } else if (noteCountDelta < 0) {
    globalFilter.noteCount = { $gte: -noteCountDelta };
  }
  if (contentBytesDelta > 0) {
    globalFilter.contentBytes = {
      $lte: MAX_GLOBAL_NOTE_CONTENT_BYTES - contentBytesDelta,
    };
  } else if (contentBytesDelta < 0) {
    globalFilter.contentBytes = { $gte: -contentBytesDelta };
  }

  const globalUpdate = await NoteUsage.updateOne(
    globalFilter,
    {
      $inc: {
        noteCount: noteCountDelta,
        contentBytes: contentBytesDelta,
      },
    },
    { session, timestamps: false },
  );
  if (globalUpdate.matchedCount !== 1) {
    throw new AppError('Shared note storage budget exceeded', 422);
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
          const existingBatch = await ImportBatch.findOne({
            user: userId,
            batchId: importBatchId,
          }).session(session);
          if (existingBatch) {
            return existingBatch.noteCount;
          }

          const legacyCount = await Note.countDocuments(
            { user: userId, importBatchId },
            { session },
          );
          if (legacyCount > 0) {
            await new ImportBatch({
              user: userId,
              batchId: importBatchId,
              noteCount: legacyCount,
            }).save({ session });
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
          );
          await new ImportBatch({
            user: userId,
            batchId: importBatchId,
            noteCount: notes.length,
          }).save({ session });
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
          );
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
  try {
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
  } catch (error) {
    throw error;
  }
}
