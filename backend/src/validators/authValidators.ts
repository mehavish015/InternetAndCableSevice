import { z } from 'zod';

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(1, 'Phone number or email is required').max(160),
    password: z.string().min(1, 'Password is required').max(128),
  })
  .strict();

export const refreshSchema = z
  .object({
    refreshToken: z.string().min(1, 'Refresh token is required'),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128).optional(),
    newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128),
  })
  .strict();
