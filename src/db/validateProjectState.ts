import type { ProjectState } from '../types';

/**
 * Local/mock fallback for project-state validation.
 *
 * The real implementation (server/src/db) validates state received from the
 * client before persisting to MySQL. This frontend copy mirrors the same shape
 * checks so imported/uploaded projects are validated without a backend.
 */
const REQUIRED_ARRAY_KEYS: (keyof ProjectState)[] = [
  'days',
  'slots',
  'rooms',
  'batches',
  'teachers',
  'courses',
  'routine',
  'unscheduled',
];

export function assertProjectState(state: unknown): asserts state is ProjectState {
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    throw new Error('Project state must be an object.');
  }

  const s = state as Record<string, unknown>;

  if (typeof s.title !== 'string' || s.title.trim().length === 0) {
    throw new Error('Project state title must be a non-empty string.');
  }

  for (const key of REQUIRED_ARRAY_KEYS) {
    if (!(key in s)) {
      throw new Error(`Project state is missing required field: ${key}.`);
    }
    if (!Array.isArray(s[key])) {
      throw new Error(`Project state field "${key}" must be an array.`);
    }
  }
}
