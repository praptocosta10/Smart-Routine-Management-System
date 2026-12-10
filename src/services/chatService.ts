import type { ChatAction } from '../chat/types';
import type { ProjectState } from '../types';

/**
 * Renderer transport for the Routine Assistant. In Electron the request goes over
 * IPC to the main process (which owns the Gemini key); in the browser it goes to
 * POST /api/chat on the Express server.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function resolveChatAction(prompt: string, projectState: ProjectState): Promise<ChatAction> {
  if (window.electronAPI && typeof window.electronAPI.resolveChatAction === 'function') {
    const result = await window.electronAPI.resolveChatAction(prompt, projectState);
    if (!result || !result.success || !result.action) {
      throw new Error(result?.error || 'The desktop assistant could not resolve that request.');
    }
    return result.action;
  }

  let response: Response;
  try {
    response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, projectState }),
    });
  } catch {
    throw new Error('Could not reach the assistant backend. Check that the server is running, then retry.');
  }

  const rawBody = await response.text();
  let data: unknown = null;
  if (rawBody.trim().length > 0) {
    try {
      data = JSON.parse(rawBody);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    if (response.status === 404 && data === null) {
      throw new Error(
        'The assistant API is not running. Start MySQL, run `npm run dev`, and open http://127.0.0.1:3000.',
      );
    }
    const serverError = isRecord(data) && typeof data.error === 'string' ? data.error : null;
    throw new Error(serverError || `The assistant request failed with HTTP ${response.status}.`);
  }

  if (!isRecord(data) || !isRecord(data.action) || typeof data.action.type !== 'string') {
    throw new Error('The assistant returned an unexpected response. Please retry.');
  }

  return data.action as unknown as ChatAction;
}
