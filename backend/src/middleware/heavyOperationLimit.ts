import type { RequestHandler } from 'express';
import { MAX_CONCURRENT_HEAVY_OPERATIONS } from '../config/noteLimits';
import AppError from '../utils/AppError';

let activeOperations = 0;
const activeUsers = new Set<string>();

const heavyOperationLimit = <
  P,
  ResBody,
  ReqBody,
  ReqQuery,
  LocalsObj extends Record<string, any>,
>(
  handler: RequestHandler<P, ResBody, ReqBody, ReqQuery, LocalsObj>,
): RequestHandler<P, ResBody, ReqBody, ReqQuery, LocalsObj> =>
  async (req, res, next) => {
    const userId = req.user?.id;
    if (!userId) {
      next(new AppError('Authentication required', 401));
      return;
    }
    if (
      activeOperations >= MAX_CONCURRENT_HEAVY_OPERATIONS ||
      activeUsers.has(userId)
    ) {
      next(new AppError('Heavy operation capacity reached; try again later.', 429));
      return;
    }

    activeOperations += 1;
    activeUsers.add(userId);
    try {
      await handler(req, res, next);
    } finally {
      activeOperations -= 1;
      activeUsers.delete(userId);
    }
  };

export default heavyOperationLimit;
