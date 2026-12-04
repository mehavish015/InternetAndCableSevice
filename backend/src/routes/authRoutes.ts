import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import { authenticate } from '../middlewares/auth.js';
import { loginRateLimiter } from '../middlewares/rateLimiters.js';
import { validate } from '../middlewares/validate.js';
import { changePasswordSchema, loginSchema, refreshSchema } from '../validators/authValidators.js';

export const authRouter = Router();

authRouter.post('/login', loginRateLimiter, validate({ body: loginSchema }), authController.login);
authRouter.post('/refresh', validate({ body: refreshSchema }), authController.refresh);
authRouter.post('/logout', authenticate({ allowMustChangePassword: true }), authController.logout);
authRouter.get('/me', authenticate({ allowMustChangePassword: true }), authController.me);
authRouter.post(
  '/change-password',
  authenticate({ allowMustChangePassword: true }),
  validate({ body: changePasswordSchema }),
  authController.changePassword
);
