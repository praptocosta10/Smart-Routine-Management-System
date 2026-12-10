import { ProjectState } from '../types';

/**
 * The renderer uses Electron IPC in the desktop app and Express in the web app.
 * Database credentials and database connections remain in backend processes.
 */

export async function loadProjectState(): Promise<ProjectState> {
  if (window.electronAPI && typeof window.electronAPI.loadProjectState === 'function') {
    try {
      return await window.electronAPI.loadProjectState();
    } catch (err) {
      throw new Error(
        `Failed to load project state through Electron: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  let response: Response;
  try {
    response = await fetch('/api/db/load');
  } catch (err) {
    try {
      const saved = localStorage.getItem('smart_routine_maker_project_v2');
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && 'rooms' in parsed && Array.isArray(parsed.rooms)) {
          console.warn('Using the legacy localStorage project because the web API is unavailable.');
          return parsed as ProjectState;
        }
      }
    } catch (storageError) {
      console.warn('Could not read the legacy localStorage project:', storageError);
    }
    throw new Error(
      `Failed to reach the web API: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || `Database request failed with HTTP ${response.status}.`);
  }
  if (data && Array.isArray(data.rooms) && Array.isArray(data.courses)) return data;
  throw new Error('The database returned an invalid project state.');
}

export async function saveProjectState(state: ProjectState): Promise<boolean> {
  if (window.electronAPI && typeof window.electronAPI.saveProjectState === 'function') {
    try {
      const res = await window.electronAPI.saveProjectState(state);
      if (!res.success) {
        console.error('Electron database save failed:', res.error || 'Unknown save error.');
      }
      return res.success;
    } catch (err) {
      console.error('Failed to save state via Electron IPC:', err);
      return false;
    }
  }

  try {
    const response = await fetch('/api/db/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state }),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      console.error('Web database save failed:', data.error || `HTTP ${response.status}.`);
      return false;
    }
    try {
      localStorage.setItem('smart_routine_maker_project_v2', JSON.stringify(state));
    } catch (storageError) {
      console.warn('Project was saved to MySQL, but the browser cache could not be updated:', storageError);
    }
    return true;
  } catch (err) {
    console.error('Failed to save state through the web API:', err);
    return false;
  }
}
