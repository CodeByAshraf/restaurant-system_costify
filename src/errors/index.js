/**
 * errors/index.js — Barrel export
 *
 * Import from here:
 *   import { useErrorHandler } from '../errors';
 *   import { normalizeError, ERROR_TYPES } from '../errors';
 */
export { useErrorHandler, withErrorHandling } from './useErrorHandler.js';
export { normalizeError, normalizeError as toAppError, ERROR_TYPES, SEVERITY, getErrorConfig } from './errorTypes.js';
