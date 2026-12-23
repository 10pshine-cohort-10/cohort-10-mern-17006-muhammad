import sanitizeHtml from 'sanitize-html';
import logger from '../config/logger';
import * as noteRepository from '../repositories/noteRepository';
import AppError from '../utils/AppError';

interface NoteInput {
  title: string;
  content: string;
}

interface NoteUpdateInput extends NoteInput {
  version?: number;
}

interface ImportInput {
  title: string;
  content?: string;
}

const clean = (html: string | undefined): string =>
  sanitizeHtml(html || '', {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(['h1', 'h2', 'u', 's']),
  });

const toDto = (note: noteRepository.NoteRecord) => ({
  id: String(note._id),
  title: note.title,
  content: note.content,
  version: note.version ?? 0,
  createdAt: note.createdAt,
  updatedAt: note.updatedAt,
});

export async function list(
  userId: string,
  search?: string,
  page = 1,
  limit = 100,
) {
  const notes = await noteRepository.findAllByUser(
    userId,
    search,
    limit,
    (page - 1) * limit,
  );
  return notes.map(toDto);
}

export async function getById(id: string, userId: string) {
  const note = await noteRepository.findById(id, userId);
  if (!note) {
    throw new AppError('Note not found', 404);
  }
  return toDto(note);
}

export async function create(userId: string, input: NoteInput) {
  const note = await noteRepository.create({
    userId,
    title: input.title,
    content: clean(input.content),
  });
  logger.info({ userId, noteId: String(note._id) }, 'Note created');
  return toDto(note);
}

export async function update(id: string, userId: string, input: NoteUpdateInput) {
  const note = await noteRepository.update(id, userId, {
    title: input.title,
    content: clean(input.content),
    expectedVersion: input.version,
  });
  if (!note) {
    if (input.version !== undefined) {
      const existing = await noteRepository.findById(id, userId);
      if (existing) {
        throw new AppError(
          'This note was updated elsewhere. Reload the latest version before saving.',
          409,
        );
      }
    }
    throw new AppError('Note not found', 404);
  }
  logger.info({ userId, noteId: id }, 'Note updated');
  return toDto(note);
}

export async function remove(id: string, userId: string): Promise<void> {
  const deleted = await noteRepository.remove(id, userId);
  if (!deleted) {
    throw new AppError('Note not found', 404);
  }
  logger.info({ userId, noteId: id }, 'Note deleted');
}

export async function* exportAll(userId: string, signal?: AbortSignal) {
  for await (const note of noteRepository.findAllForExport(userId, signal)) {
    yield {
      title: note.title,
      content: note.content,
      createdAt: note.createdAt,
    };
  }
}

export async function importMany(
  userId: string,
  notes: ImportInput[],
  batchId?: string,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted();
  const cleaned = notes.map((note) => ({
    title: note.title,
    content: clean(note.content),
  }));
  signal?.throwIfAborted();
  const count = await noteRepository.createMany(userId, cleaned, batchId, signal);
  logger.info({ userId, count }, 'Notes imported');
  return count;
}
