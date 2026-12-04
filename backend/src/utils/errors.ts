export interface FieldValidationError {
  field: string;
  message: string;
}

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly errors?: FieldValidationError[];
  public readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    opts?: { errors?: FieldValidationError[]; details?: Record<string, unknown> }
  ) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.errors = opts?.errors;
    this.details = opts?.details;
  }
}

export const Errors = {
  validation: (message: string, errors?: FieldValidationError[]) =>
    new AppError(400, 'VALIDATION_ERROR', message, { errors }),
  unauthorized: (message = 'Authentication required') =>
    new AppError(401, 'UNAUTHORIZED', message),
  accountLocked: (message: string) =>
    new AppError(423, 'ACCOUNT_LOCKED', message),
  passwordChangeRequired: (message = 'Password change required before continuing') =>
    new AppError(403, 'PASSWORD_CHANGE_REQUIRED', message),
  forbidden: (message = 'You do not have permission to perform this action') =>
    new AppError(403, 'FORBIDDEN', message),
  notFound: (message = 'Resource not found') =>
    new AppError(404, 'NOT_FOUND', message),
  conflict: (message: string, details?: Record<string, unknown>) =>
    new AppError(409, 'CONFLICT', message, { details }),
  duplicateWarning: (message: string, details?: Record<string, unknown>) =>
    new AppError(409, 'DUPLICATE_WARNING', message, { details }),
  rateLimited: (message = 'Too many requests. Please try again later.') =>
    new AppError(429, 'RATE_LIMITED', message),
};
