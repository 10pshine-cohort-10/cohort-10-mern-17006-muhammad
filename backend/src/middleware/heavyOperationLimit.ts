import type { RequestHandler } from 'express';
import { MAX_CONCURRENT_HEAVY_OPERATIONS } from '../config/noteLimits';
import AppError from '../utils/AppError';

let activeOperations = 0;
const activeUsers = new Set<string>();

const heavyOperationLimit: RequestHandler = (req, res, next) => {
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
  let released = false;
  const release = () => {
    if (released) {
      return;
    }
    released = true;
    activeOperations -= 1;
    activeUsers.delete(userId);
  };

  res.once('finish', release);
  res.once('close', release);
  next();
};

export default heavyOperationLimit;
