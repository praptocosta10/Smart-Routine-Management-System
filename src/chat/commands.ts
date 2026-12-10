import type { ChatAction } from './types';
import type { ProjectState } from '../types';
import { UNIVERSITY_SAMPLE_PROJECT, HIGHSCHOOL_SAMPLE_PROJECT } from '../data/sampleData';

/**
 * Local/mock fallback for the Routine Assistant command resolver.
 *
 * The real implementation (server/src/chat) parses prompts with an AI provider
 * and executes mutations on the project state. This local copy handles a small
 * set of built-in commands directly in the browser, so the assistant never
 * crashes the UI when no AI backend is reachable.
 */
export interface ChatActionResult {
  action: ChatAction;
  nextState?: ProjectState;
  tab?: string;
  reply: string;
}

const HELP_TEXT =
  'Here are things you can ask me: ' +
  '"Generate a new routine", "What is unscheduled?", "Add a room called Room 501 with capacity 45", ' +
  '"Add a teacher named Dr. Rahman, priority 1", "Clear the routine", "Reset the whole project".';

function cloneState(state: ProjectState): ProjectState {
  return JSON.parse(JSON.stringify(state)) as ProjectState;
}

export function runChatAction(state: ProjectState, action: ChatAction): ChatActionResult {
  switch (action.type) {
    case 'generateRoutine': {
      return {
        action,
        tab: 'routine',
        reply:
          "Use the Generate Routine button on the Class Routine tab to build a conflict-free schedule from your current days, slots, rooms, teachers and courses.",
      };
    }

    case 'clearRoutine': {
      const nextState = cloneState(state);
      nextState.routine = [];
      nextState.unscheduled = [];
      return {
        action,
        nextState,
        tab: 'routine',
        reply: 'Routine cleared — all scheduled sessions were removed.',
      };
    }

    case 'resetProject': {
      const nextState = cloneState(UNIVERSITY_SAMPLE_PROJECT);
      nextState.routine = [];
      nextState.unscheduled = [];
      return {
        action,
        nextState,
        tab: 'routine',
        reply: 'Project reset to the University CSE sample preset.',
      };
    }

    case 'loadPreset': {
      const preset = action.preset === 'highschool' ? HIGHSCHOOL_SAMPLE_PROJECT : UNIVERSITY_SAMPLE_PROJECT;
      const nextState = cloneState(preset);
      nextState.routine = [];
      nextState.unscheduled = [];
      return {
        action,
        nextState,
        tab: 'routine',
        reply: `Loaded ${action.preset === 'highschool' ? 'High School' : 'University CSE'} preset.`,
      };
    }

    case 'addRoom':
    case 'addTeacher':
    case 'addCourse':
    case 'help':
    case 'unscheduled':
    case 'unknown':
    default: {
      return {
        action,
        reply:
          action.reply ||
          "I can't reach the AI provider right now. Use the panels to add rooms, teachers and courses, then generate the routine, or try 'Help'.",
      };
    }
  }
}
