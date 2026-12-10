import type { ProjectState } from '../types';

/**
 * Local/mock fallback for the project-state persistence layer.
 *
 * The real implementation (server/src/db) persists to MySQL. Until a MySQL
 * backend is running, this keeps the frontend usable by round-tripping through
 * browser localStorage. Nothing here talks to the network, so Vite starts and
 * the UI runs without a database.
 */
const STORAGE_KEY = 'smart-routine-project';

export async function loadProjectState(): Promise<ProjectState | null> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.days)) {
      return null;
    }
    return parsed as ProjectState;
  } catch (err) {
    console.warn('Could not load the project from local storage:', err);
    return null;
  }
}

export async function saveProjectState(state: ProjectState): Promise<boolean> {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (err) {
    console.warn('Could not save the project to local storage:', err);
    return false;
  }
}
