import type { Request, RequestHandler } from 'express';
import type { HydratedDocument } from 'mongoose';
import Note, { type NoteDocument } from '../models/Note';
import AppError from '../utils/AppError';

interface NoteInput {
  title: string;
  content: string;
}

interface ImportInput {
  notes: NoteInput[];
}

function getUserId(req: Request): string {
  if (!req.user) throw new AppError('Authentication required', 401);
  return req.user.id;
}

function serializeNote(note: HydratedDocument<NoteDocument>) {
  return {
    id: note._id.toString(),
    title: note.title,
    content: note.content,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
  };
}

export const list: RequestHandler = async (req, res, next) => {
  try {
    const user = getUserId(req);
    const search = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const filter: Record<string, unknown> = { user };
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const expression = new RegExp(escapedSearch, 'i');
      filter.$or = [{ title: expression }, { content: expression }];
    }

    const notes = await Note.find(filter).sort({ updatedAt: -1 });
    res.json({ status: 'success', notes: notes.map(serializeNote) });
  } catch (error) {
    next(error);
  }
};

export const get: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const note = await Note.findOne({ _id: req.params.id, user: getUserId(req) });
    if (!note) throw new AppError('Note not found', 404);
    res.json({ status: 'success', note: serializeNote(note) });
  } catch (error) {
    next(error);
  }
};

export const create: RequestHandler<Record<string, never>, unknown, NoteInput> = async (
  req,
  res,
  next,
) => {
  try {
    const note = await Note.create({ ...req.body, user: getUserId(req) });
    res.status(201).json({ status: 'success', note: serializeNote(note) });
  } catch (error) {
    next(error);
  }
};

export const update: RequestHandler<{ id: string }, unknown, NoteInput> = async (
  req,
  res,
  next,
) => {
  try {
    const note = await Note.findOneAndUpdate(
      { _id: req.params.id, user: getUserId(req) },
      req.body,
      { new: true, runValidators: true },
    );
    if (!note) throw new AppError('Note not found', 404);
    res.json({ status: 'success', note: serializeNote(note) });
  } catch (error) {
    next(error);
  }
};

export const remove: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const note = await Note.findOneAndDelete({
      _id: req.params.id,
      user: getUserId(req),
    });
    if (!note) throw new AppError('Note not found', 404);
    res.json({ status: 'success' });
  } catch (error) {
    next(error);
  }
};

export const exportNotes: RequestHandler = async (req, res, next) => {
  try {
    const notes = await Note.find({ user: getUserId(req) }).sort({ updatedAt: -1 });
    res.json({
      status: 'success',
      notes: notes.map((note) => ({
        title: note.title,
        content: note.content,
        createdAt: note.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    next(error);
  }
};

export const importNotes: RequestHandler<
  Record<string, never>,
  unknown,
  ImportInput
> = async (req, res, next) => {
  try {
    const user = getUserId(req);
    const notes = await Note.insertMany(
      req.body.notes.map((note) => ({ ...note, user })),
    );
    res.status(201).json({ status: 'success', imported: notes.length });
  } catch (error) {
    next(error);
  }
};
