/**
 * Local/mock fallback types for the Routine Assistant chat layer.
 *
 * The real implementation (server/src/chat) resolves prompts through an AI
 * provider. Until a backend is running, these types describe the small set of
 * built-in command actions the local command parser understands.
 */
/**
 * Result shape returned to an Electron preload when a chat action is resolved.
 * Only used as a type on the optional ElectronAPI.resolveChatAction member.
 */
export interface ElectronChatResult {
  success: boolean;
  error?: string;
  action?: ChatAction | null;
}

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  isError?: boolean;
}

export interface BaseChatAction {
  handledLocally: boolean;
  reply: string;
}

export interface UnknownAction extends BaseChatAction {
  type: 'unknown';
}

export interface HelpAction extends BaseChatAction {
  type: 'help';
}

export interface GenerateRoutineAction extends BaseChatAction {
  type: 'generateRoutine';
}

export interface UnscheduledAction extends BaseChatAction {
  type: 'unscheduled';
}

export interface ClearRoutineAction extends BaseChatAction {
  type: 'clearRoutine';
}

export interface ResetProjectAction extends BaseChatAction {
  type: 'resetProject';
}

export interface LoadPresetAction extends BaseChatAction {
  type: 'loadPreset';
  preset: 'university' | 'highschool';
}

export interface AddRoomAction extends BaseChatAction {
  type: 'addRoom';
  name: string;
  roomType: 'Theory' | 'Lab' | 'Tutorial' | 'Auditorium' | 'Other';
  capacity: number;
}

export interface AddTeacherAction extends BaseChatAction {
  type: 'addTeacher';
  name: string;
  priority: number;
}

export interface AddCourseAction extends BaseChatAction {
  type: 'addCourse';
  code: string;
  title: string;
  teacherId: string;
  roomId: string;
  batchId: string;
  courseType: 'theory' | 'lab' | 'tutorial' | 'project' | 'other';
  sessionsPerWeek: number;
  durationSlots: number;
}

export type ChatAction =
  | UnknownAction
  | HelpAction
  | GenerateRoutineAction
  | UnscheduledAction
  | ClearRoutineAction
  | ResetProjectAction
  | LoadPresetAction
  | AddRoomAction
  | AddTeacherAction
  | AddCourseAction;
