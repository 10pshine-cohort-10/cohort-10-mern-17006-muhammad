import 'dotenv/config';
import app from './app';
import connectDB from './config/db';
import logger from './config/logger';
import ImportBatch from './models/ImportBatch';
import Note from './models/Note';
import NoteUsage from './models/NoteUsage';
import User from './models/User';
import { validateJwtConfig } from './services/authService';

const PORT = process.env.PORT || 5000;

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
  await User.updateMany(
    {
      $or: [
        { noteCount: { $exists: false } },
        { noteContentBytes: { $exists: false } },
      ],
    },
    [
      {
        $set: {
          noteCount: { $ifNull: ['$noteCount', 0] },
          noteContentBytes: { $ifNull: ['$noteContentBytes', 0] },
        },
      },
    ],
    { timestamps: false },
  );

  await NoteUsage.updateOne(
    { scope: 'global' },
    { $setOnInsert: { noteCount: 0, contentBytes: 0 } },
    { upsert: true },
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
