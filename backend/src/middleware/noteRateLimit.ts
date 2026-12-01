import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Request } from 'express';
import {
  HEAVY_NOTES_REQUESTS_PER_MINUTE,
  NOTES_REQUESTS_PER_MINUTE,
} from '../config/noteLimits';

function keyForUser(req: Request): string {
  return req.user?.id ?? ipKeyGenerator(req.ip ?? '0.0.0.0');
}

function createLimiter(limit: number) {
  return rateLimit({
    windowMs: 60 * 1000,
    limit,
    keyGenerator: keyForUser,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        status: 'error',
        message: 'Rate limit exceeded; try again later.',
      });
    },
  });
}

export const notesRateLimit = createLimiter(NOTES_REQUESTS_PER_MINUTE);
export const heavyNotesRateLimit = createLimiter(
  HEAVY_NOTES_REQUESTS_PER_MINUTE,
);
