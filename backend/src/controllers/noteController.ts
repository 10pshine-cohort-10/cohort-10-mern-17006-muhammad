import type { RequestHandler } from 'express';
import * as noteService from '../services/noteService';
import AppError from '../utils/AppError';
import isValidId from '../utils/isValidId';

function parseId(value: string | undefined): string {
  if (!isValidId(value)) {
    throw new AppError('Invalid note id', 400);
  }
  return value;
}

function requireUser(req: Parameters<RequestHandler>[0]): string {
  if (!req.user) {
    throw new AppError('Authentication required', 401);
  }
  return req.user.id;
}

export const list: RequestHandler = async (req, res, next) => {
  try {
    const search = typeof req.query.q === 'string' ? req.query.q : undefined;
    const notes = await noteService.list(requireUser(req), search);
    res.json({ status: 'success', notes });
  } catch (error) {
    next(error);
  }
};

export const get: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    const note = await noteService.getById(parseId(req.params.id), requireUser(req));
    res.json({ status: 'success', note });
  } catch (error) {
    next(error);
  }
};

export const create: RequestHandler<
  Record<string, never>,
  unknown,
  { title: string; content: string }
> = async (req, res, next) => {
  try {
    const note = await noteService.create(requireUser(req), req.body);
    res.status(201).json({ status: 'success', note });
  } catch (error) {
    next(error);
  }
};

export const update: RequestHandler<
  { id: string },
  unknown,
  { title: string; content: string }
> = async (req, res, next) => {
  try {
    const note = await noteService.update(
      parseId(req.params.id),
      requireUser(req),
      req.body,
    );
    res.json({ status: 'success', note });
  } catch (error) {
    next(error);
  }
};

export const remove: RequestHandler<{ id: string }> = async (req, res, next) => {
  try {
    await noteService.remove(parseId(req.params.id), requireUser(req));
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const exportAll: RequestHandler = async (req, res, next) => {
  try {
    const notes = await noteService.exportAll(requireUser(req));
    res.json({ status: 'success', notes });
  } catch (error) {
    next(error);
  }
};

export const importMany: RequestHandler<
  Record<string, never>,
  unknown,
  { notes: Array<{ title: string; content?: string }> }
> = async (req, res, next) => {
  try {
    const count = await noteService.importMany(requireUser(req), req.body.notes);
    res.status(201).json({ status: 'success', imported: count });
  } catch (error) {
    next(error);
  }
};
