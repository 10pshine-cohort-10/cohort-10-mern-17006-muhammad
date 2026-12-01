import 'dotenv/config';
import app from './app';
import connectDB from './config/db';
import logger from './config/logger';
import ImportBatch from './models/ImportBatch';
import Note from './models/Note';
import NoteUsage from './models/NoteUsage';
import User from './models/User';
import type { Types } from 'mongoose';
import { validateJwtConfig } from './services/authService';

const PORT = process.env.PORT || 5000;

interface NoteUsageAggregate {
  _id: Types.ObjectId;
  noteCount: number;
  contentBytes: number;
}

async function replaceLegacyNoteBatchIndex(): Promise<void> {
  const indexes = await Note.collection.indexes();
  const replacementIndex = indexes.find(
    (index) =>
      index.key.user === 1 &&
      index.key.importBatchId === 1 &&
      index.unique !== true &&
      index.sparse === true,
  );
  if (!replacementIndex) {
    throw new Error('Replacement note import index was not created');
  }

  const legacyIndex = indexes.find(
    (index) =>
      index.key.user === 1 &&
      index.key.importBatchId === 1 &&
      index.unique === true,
  );
  if (!legacyIndex?.name) {
    return;
  }

  try {
    await Note.collection.dropIndex(legacyIndex.name);
  } catch (error: unknown) {
    if (
      typeof error !== 'object' ||
      error === null ||
      !('code' in error) ||
      error.code !== 27
    ) {
      throw error;
    }
  }
}

async function initializeNoteUsage(): Promise<void> {
  const usageByUser = await Note.aggregate<NoteUsageAggregate>([
    {
      $group: {
        _id: '$user',
        noteCount: { $sum: 1 },
        contentBytes: {
          $sum: { $strLenBytes: { $ifNull: ['$content', ''] } },
        },
      },
    },
  ]).exec();
  const usageByUserId = new Map(
    usageByUser.map((usage) => [usage._id.toString(), usage]),
  );
  const usersMissingUsage = await User.find({
    $or: [
      { noteCount: { $exists: false } },
      { noteContentBytes: { $exists: false } },
    ],
  })
    .select('_id noteCount noteContentBytes')
    .lean();
  const userUpdates: Parameters<typeof User.bulkWrite>[0] = [];

  for (const user of usersMissingUsage) {
    const usage = usageByUserId.get(user._id.toString());
    const set: Record<string, number> = {};
    const filter: Record<string, unknown> = { _id: user._id };

    if (typeof user.noteCount !== 'number') {
      set.noteCount = usage?.noteCount ?? 0;
      filter.noteCount = { $exists: false };
    }
    if (typeof user.noteContentBytes !== 'number') {
      set.noteContentBytes = usage?.contentBytes ?? 0;
      filter.noteContentBytes = { $exists: false };
    }

    if (Object.keys(set).length > 0) {
      userUpdates.push({
        updateOne: {
          filter,
          update: { $set: set },
        },
      });
    }
  }

  if (userUpdates.length > 0) {
    await User.bulkWrite(userUpdates, { timestamps: false });
  }

  const totalUsage = usageByUser.reduce(
    (total, usage) => ({
      noteCount: total.noteCount + usage.noteCount,
      contentBytes: total.contentBytes + usage.contentBytes,
    }),
    { noteCount: 0, contentBytes: 0 },
  );

  await NoteUsage.updateOne(
    { scope: 'global' },
    { $setOnInsert: totalUsage },
    { upsert: true, timestamps: false },
  );
  await NoteUsage.updateOne(
    { scope: 'global', noteCount: { $exists: false } },
    { $set: { noteCount: totalUsage.noteCount } },
    { timestamps: false },
  );
  await NoteUsage.updateOne(
    { scope: 'global', contentBytes: { $exists: false } },
    { $set: { contentBytes: totalUsage.contentBytes } },
    { timestamps: false },
  );
}

(async () => {
  try {
    validateJwtConfig();
    await connectDB();
    await Note.init();
    await Promise.all([
      User.init(),
      Note.createIndexes(),
      ImportBatch.init(),
      NoteUsage.init(),
    ]);
    await replaceLegacyNoteBatchIndex();
    await initializeNoteUsage();

    const server = app.listen(PORT);

    server.on('error', (error) => {
      logger.fatal({ err: error }, `Failed to start server on port ${PORT}`);
      process.exit(1);
    });

    server.on('listening', () => logger.info(`Server running on port ${PORT}`));
  } catch (error: unknown) {
    logger.fatal({ err: error }, 'Failed to start server');
    process.exit(1);
  }
})();

process.on('unhandledRejection', (reason: unknown) => {
  logger.fatal({ err: reason }, 'Unhandled promise rejection');
  process.exit(1);
});

process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  process.exit(1);
});
