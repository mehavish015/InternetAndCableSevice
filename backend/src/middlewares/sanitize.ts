import type { NextFunction, Request, Response } from 'express';
import { Errors } from '../utils/errors.js';

function containsUnsafeKey(value: unknown): boolean {
  if (value === null || value === undefined || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(containsUnsafeKey);
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor') {
      return true;
    }
    if (containsUnsafeKey(val)) return true;
  }
  return false;
}

/**
 * Rejects MongoDB query operators ($gt, $ne, $where, etc.) and prototype pollution keys
 * anywhere in request body, query, or route parameters (NFR-SEC-05).
 */
export function noSqlSanitizer(req: Request, _res: Response, next: NextFunction): void {
  if (containsUnsafeKey(req.body) || containsUnsafeKey(req.query) || containsUnsafeKey(req.params)) {
    next(Errors.validation('Unsafe operators or invalid keys detected in request payload.'));
    return;
  }
  next();
}
