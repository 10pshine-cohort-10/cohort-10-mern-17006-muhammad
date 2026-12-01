import sanitizeHtml from 'sanitize-html';
import logger from '../config/logger';
import * as noteRepository from '../repositories/noteRepository';
import AppError from '../utils/AppError';

interface NoteInput {
  title: string;
  content: string;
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
  createdAt: note.createdAt,
  updatedAt: note.updatedAt,
});

export async function list(
  userId: string,
  search?: string,
  page = 1,
  limit = 100,
) {
  let notes;
  try {
    notes = await noteRepository.findAllByUser(
      userId,
      search,
      limit,
      (page - 1) * limit,
    );
  } catch (error) {
    throw error;
  }
  return notes.map(toDto);
}

export async function getById(id: string, userId: string) {
  let note;
  try {
    note = await noteRepository.findById(id, userId);
  } catch (error) {
    throw error;
  }
  if (!note) {
    throw new AppError('Note not found', 404);
  }
  return toDto(note);
}

export async function create(userId: string, input: NoteInput) {
  let note;
  try {
    note = await noteRepository.create({
      userId,
      title: input.title,
      content: clean(input.content),
    });
  } catch (error) {
    throw error;
  }
  logger.info({ userId, noteId: String(note._id) }, 'Note created');
  return toDto(note);
}

export async function update(id: string, userId: string, input: NoteInput) {
  let note;
  try {
    note = await noteRepository.update(id, userId, {
      title: input.title,
      content: clean(input.content),
    });
  } catch (error) {
    throw error;
  }
  if (!note) {
    throw new AppError('Note not found', 404);
  }
  logger.info({ userId, noteId: id }, 'Note updated');
  return toDto(note);
}

export async function remove(id: string, userId: string): Promise<void> {
  let deleted;
  try {
    deleted = await noteRepository.remove(id, userId);
  } catch (error) {
    throw error;
  }
  if (!deleted) {
    throw new AppError('Note not found', 404);
  }
  logger.info({ userId, noteId: id }, 'Note deleted');
}

export async function* exportAll(userId: string, signal?: AbortSignal) {
  try {
    for await (const note of noteRepository.findAllForExport(userId, signal)) {
      yield {
        title: note.title,
        content: note.content,
        createdAt: note.createdAt,
      };
    }
  } catch (error) {
    throw error;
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
  let count;
  try {
    count = await noteRepository.createMany(userId, cleaned, batchId, signal);
  } catch (error) {
    throw error;
  }
  logger.info({ userId, count }, 'Notes imported');
  return count;
}
