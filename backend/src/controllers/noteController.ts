import type { RequestHandler, Response } from 'express';
import { EXPORT_TIMEOUT_MS } from '../config/noteLimits';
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

function waitForDrain(res: Response, signal: AbortSignal): Promise<boolean> {
  if (res.destroyed || signal.aborted) {
    return Promise.resolve(false);
  }

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      res.removeListener('drain', onDrain);
      res.removeListener('close', onClose);
      res.removeListener('error', onError);
      signal.removeEventListener('abort', onAbort);
    };
    const onDrain = () => {
      cleanup();
      resolve(true);
    };
    const onClose = () => {
      cleanup();
      resolve(false);
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };
    const onAbort = () => {
      cleanup();
      resolve(false);
    };

    res.once('drain', onDrain);
    res.once('close', onClose);
    res.once('error', onError);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function writeChunk(
  res: Response,
  chunk: string,
  signal: AbortSignal,
): Promise<boolean> {
  if (res.destroyed || signal.aborted) {
    return false;
  }
  return res.write(chunk) || (await waitForDrain(res, signal));
}

function positiveInt(value: unknown, fallback: number, max: number): number {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.min(parsed, max);
}

export const list: RequestHandler = async (req, res, next) => {
  try {
    const search = typeof req.query.q === 'string' ? req.query.q : undefined;
    const page = positiveInt(req.query.page, 1, 10000);
    const limit = positiveInt(req.query.limit, 100, 500);
    const notes = await noteService.list(requireUser(req), search, page, limit);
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
  { title: string; content: string; version: number }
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
  const abortController = new AbortController();
  const abortOnRequestAborted = () => abortController.abort();
  const abortOnResponseClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    abortController.abort();
  }, EXPORT_TIMEOUT_MS);
  req.once('aborted', abortOnRequestAborted);
  res.once('close', abortOnResponseClose);

  try {
    const userId = requireUser(req);
    res.status(200).type('json');
    if (
      !(await writeChunk(
        res,
        '{"status":"success","notes":[',
        abortController.signal,
      ))
    ) {
      if (timedOut && !res.destroyed) {
        res.destroy();
      }
      return;
    }

    let first = true;
    for await (const note of noteService.exportAll(
      userId,
      abortController.signal,
    )) {
      const chunk = `${first ? '' : ','}${JSON.stringify(note)}`;
      if (!(await writeChunk(res, chunk, abortController.signal))) {
        if (timedOut && !res.destroyed) {
          res.destroy();
        }
        return;
      }
      first = false;
    }
    if (abortController.signal.aborted) {
      if (timedOut && !res.destroyed) {
        res.destroy();
      }
      return;
    }
    res.end('],"complete":true}');
  } catch (error) {
    if (!abortController.signal.aborted) {
      next(error);
    } else if (timedOut && !res.destroyed) {
      res.destroy();
    }
  } finally {
    clearTimeout(timeout);
    req.removeListener('aborted', abortOnRequestAborted);
    res.removeListener('close', abortOnResponseClose);
  }
};

export const importMany: RequestHandler<
  Record<string, never>,
  unknown,
  { notes: Array<{ title: string; content?: string }>; batchId?: string }
> = async (req, res, next) => {
  const abortController = new AbortController();
  const abortOnRequestAborted = () => abortController.abort();
  const abortOnResponseClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  req.once('aborted', abortOnRequestAborted);
  res.once('close', abortOnResponseClose);

  try {
    const count = await noteService.importMany(
      requireUser(req),
      req.body.notes,
      req.body.batchId,
      abortController.signal,
    );
    if (!abortController.signal.aborted) {
      res.status(201).json({ status: 'success', imported: count });
    }
  } catch (error) {
    if (!abortController.signal.aborted) {
      next(error);
    }
  } finally {
    req.removeListener('aborted', abortOnRequestAborted);
    res.removeListener('close', abortOnResponseClose);
  }
};
