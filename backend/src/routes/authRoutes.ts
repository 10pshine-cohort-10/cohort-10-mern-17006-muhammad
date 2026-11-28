import { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import * as controller from '../controllers/authController';
import auth from '../middleware/auth';
import validate from '../middleware/validate';
import { loginSchema, registerSchema } from '../validators/authValidators';

const router = Router();
const rateLimitOptions = {
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
};
const registerLimiter = rateLimit(rateLimitOptions);
const loginLimiter = rateLimit(rateLimitOptions);
const profileLimiter = rateLimit({
  ...rateLimitOptions,
  keyGenerator: (req) => req.user?.id ?? ipKeyGenerator(req.ip ?? '0.0.0.0'),
});

router.post('/register', registerLimiter, validate(registerSchema), controller.register);
router.post('/login', loginLimiter, validate(loginSchema), controller.login);
router.get('/me', auth, profileLimiter, controller.me);

export default router;
