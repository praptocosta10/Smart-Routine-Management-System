import type { ChatAction } from '../chat/types';
import type { ProjectState } from '../types';

/**
 * Local/mock fallback for the Routine Assistant action resolver.
 *
 * The real implementation (server/src/chat) calls an AI provider to turn a
 * free-form prompt into a structured action. Until a backend is running, this
 * local copy maps a few common phrases to built-in command actions, so the
 * assistant stays functional offline without crashing the UI.
 */
export async function resolveChatAction(
  prompt: string,
  projectState: ProjectState,
): Promise<ChatAction> {
  const text = prompt.trim();
  const lowered = text.toLowerCase();

  if (/^(help|what can you do\??)$/i.test(text)) {
    return {
      type: 'help',
      handledLocally: true,
      reply:
        'Try: "Generate a new routine", "What is unscheduled?", "Clear the routine", "Reset the whole project", or "Load the university preset".',
    };
  }

  if (/generate\s+(a\s+)?new\s+routine/i.test(lowered)) {
    return {
      type: 'generateRoutine',
      handledLocally: true,
      reply: 'Generate the routine from the Class Routine tab to place all your sessions conflict-free.',
    };
  }

  if (/what('?s|\s+is)\s+unscheduled/i.test(lowered)) {
    const unscheduledCount = projectState.unscheduled?.length ?? 0;
    return {
      type: 'unscheduled',
      handledLocally: true,
      reply: unscheduledCount === 0
        ? 'All sessions are scheduled — nothing is unscheduled right now.'
        : `${unscheduledCount} session(s) are currently unscheduled. Check the Class Routine tab for details.`,
    };
  }

  if (/clear\s+(the\s+)?routine/i.test(lowered)) {
    return {
      type: 'clearRoutine',
      handledLocally: true,
      reply: 'Clearing the routine — all scheduled sessions will be removed.',
    };
  }

  if (/reset\s+(the\s+)?(whole\s+)?project/i.test(lowered)) {
    return {
      type: 'resetProject',
      handledLocally: true,
      reply: 'Resetting the project to the University CSE sample preset.',
    };
  }

  if (/load\s+(the\s+)?(university|high.school)\s+preset/i.test(lowered)) {
    const preset = /high.school/i.test(lowered) ? 'highschool' : 'university';
    return {
      type: 'loadPreset',
      preset,
      handledLocally: true,
      reply: `Loading ${preset === 'highschool' ? 'High School' : 'University CSE'} preset.`,
    };
  }

  // No AI provider reachable: fall back to a helpful unknown action instead of throwing.
  return {
    type: 'unknown',
    handledLocally: true,
    reply:
      "I can't reach the AI provider right now. Use the panels to add rooms, teachers and courses, then generate the routine, or try 'Help'.",
  };
}
