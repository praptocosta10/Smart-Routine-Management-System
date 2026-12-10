import type { CourseType, ProjectState, Room } from '../types';

export type ChatPreset = 'university' | 'highschool';

/** Set by the built-in command parser when no AI provider could answer. */
export interface LocalActionMarker {
  handledLocally?: boolean;
}

export type ChatAction = (
  | { type: 'generate'; message?: string }
  | { type: 'clearRoutine'; message?: string }
  | { type: 'resetProject'; message?: string }
  | { type: 'loadPreset'; preset: ChatPreset; message?: string }
  | {
      type: 'addRoom';
      roomName: string;
      roomType?: Room['type'];
      capacity?: number;
      message?: string;
    }
  | {
      type: 'addTeacher';
      teacherName: string;
      teacherInitial?: string;
      priority?: number;
      message?: string;
    }
  | {
      type: 'addBatch';
      batchName: string;
      studentCount?: number;
      message?: string;
    }
  | {
      type: 'addCourse';
      courseCode: string;
      courseTitle?: string;
      teacherName: string;
      roomName: string;
      batchName: string;
      courseType?: CourseType;
      sessionsPerWeek?: number;
      durationSlots?: number;
      message?: string;
    }
  | { type: 'deleteCourse'; courseCode: string; message?: string }
  | {
      type: 'moveClass';
      courseCode: string;
      day: string;
      startSlotIndex: number;
      message?: string;
    }
  | { type: 'reply'; message: string }
) &
  LocalActionMarker;

export interface ChatResult {
  reply: string;
  nextState?: ProjectState;
  tab?: 'days' | 'rooms' | 'batches' | 'teachers' | 'courses' | 'routine';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
}

export interface ChatActionRequest {
  prompt: string;
  projectState: ProjectState;
}

export interface ChatActionResponse {
  action: ChatAction;
}

export interface ElectronChatResult {
  success: boolean;
  error?: string;
  action?: ChatAction;
}
