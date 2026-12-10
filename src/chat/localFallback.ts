import type { CourseType, ProjectState, Room } from '../types';
import type { ChatAction } from './types';

/**
 * Deterministic command parser for the Routine Assistant. It runs only after the AI providers in
 * `geminiResolver` have been tried and failed (rejected key, quota, outage), so the assistant can still
 * change the project with the documented phrasings instead of dead-ending on a provider error. It never
 * guesses: anything it cannot read exactly returns a short instruction instead of changing data.
 */

const ROOM_TYPES: Room['type'][] = ['Theory', 'Lab', 'Tutorial', 'Auditorium', 'Other'];
const COURSE_TYPES: CourseType[] = ['theory', 'lab', 'tutorial', 'project', 'other'];

export const LOCAL_COMMAND_HELP = [
  'No AI provider is reachable right now, so I am using the built-in command parser. It understands:',
  '• "generate the routine"',
  '• "add a room called Room 501 with capacity 45"',
  '• "add a teacher named Dr. Rahman with initial DR and priority 2"',
  '• "add a level-term called L5T1 with 50 students"',
  '• "add course ICE 3143 for AKP in Lab 305 for L3T2, lab, 1 session of 2 slots"',
  '• "move ICE 3143 to Monday slot 2"',
  '• "delete course ICE 3143"',
  '• "clear the routine" or "reset the project"',
].join('\n');

function squash(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function localReply(message: string): ChatAction {
  return { type: 'reply', message, handledLocally: true };
}

/** Text after “called/named/keyword”, stopping at the next field word or comma. */
function matchName(text: string, keywords: string[]): string | null {
  for (const keyword of keywords) {
    const pattern = new RegExp(
      `${keyword}\\s+(.+?)(?=\\s+(?:with|having|capacity|seats?|and|type|priority|initial|students?|of)\\b|,|$)`,
      'i',
    );
    const match = text.match(pattern);
    if (match) {
      const value = match[1]
        .replace(/^[:\s]+/, '')
        .replace(/^(?:called|named)\s+/i, '')
        .replace(/[.,;]+$/, '')
        .trim();
      if (value) return value;
    }
  }
  return null;
}

function roomTypeFromText(lower: string): Room['type'] | undefined {
  for (const type of ROOM_TYPES) {
    if (lower.includes(type.toLowerCase())) return type;
  }
  return undefined;
}

function courseTypeFromText(lower: string): CourseType | undefined {
  for (const type of COURSE_TYPES) {
    if (new RegExp(`\\b${type}\\b`, 'i').test(lower)) return type;
  }
  return undefined;
}

/** A course code such as `ICE 3143` or `CSE-101`, ignoring lookalikes such as “slot 2” or “Room 501”. */
function courseCodeFromText(text: string): string | null {
  const candidates = text.match(/\b[A-Za-z]{2,6}[\s-]?\d{2,5}[A-Za-z]?\b/g) ?? [];
  for (const candidate of candidates) {
    if (/\b(room|slot|capacity|seat|batch|level|term|priority|initial|week|student)\b/i.test(candidate)) continue;
    return candidate.replace(/[.,;]+$/, '').trim();
  }
  return null;
}

function slotIndexFromText(lower: string, state: ProjectState): number | null {
  const numbered = lower.match(/\bslot\s*#?\s*(\d+)\b/);
  if (numbered) {
    const index = Number(numbered[1]) - 1;
    if (index >= 0 && index < state.slots.length) return index;
  }
  for (const [index, slot] of state.slots.entries()) {
    const start = slot.label.split('-')[0]?.trim() ?? '';
    const candidates = [start, start.replace(/^0/, '')].filter(Boolean);
    if (candidates.some((time) => time.length > 3 && lower.includes(time.toLowerCase()))) return index;
  }
  return null;
}

export function parseLocalChatAction(prompt: string, state: ProjectState): ChatAction | null {
  const text = squash(prompt);
  const lower = text.toLowerCase();
  const adds = /\b(add|create|new)\b/.test(lower);

  const qualitative = /\b(prettier|pretty|better|nicer|cleaner|smaller|bigger|tidy|printable|colou?rful)\b/.test(lower);
  const explicitGenerate = /\b(generate|regenerate|re-generate|build|prepare|refresh)\b/.test(lower);
  const anyGenerateVerb = explicitGenerate || /\b(create|make)\b/.test(lower);
  if (anyGenerateVerb && /\b(routine|schedule|timetable)\b/.test(lower) && (!qualitative || explicitGenerate)) {
    return { type: 'generate', handledLocally: true };
  }

  if (/\b(clear|empty|remove|delete|wipe)\b/.test(lower) && /\b(routine|schedule|timetable|classes)\b/.test(lower)) {
    return { type: 'clearRoutine', handledLocally: true };
  }

  if (/\breset\b/.test(lower) && /\b(project|everything|all data|workspace|app)\b/.test(lower)) {
    return { type: 'resetProject', handledLocally: true };
  }

  if (adds && /\b(room|labs?|hall|auditorium)\b/.test(lower) && !/\b(course|class|subject)\b/.test(lower)) {
    const roomName = matchName(text, ['called', 'named', 'room']);
    if (!roomName) {
      return localReply('What should the room be called? For example: “add a room called Room 501 with capacity 45”.');
    }
    const capacityMatch = text.match(/\b(?:capacity|seats?)\s*(?:of\s*)?(\d+)/i) ?? text.match(/(\d+)\s*seats?\b/i);
    return {
      type: 'addRoom',
      roomName,
      roomType: roomTypeFromText(lower),
      capacity: capacityMatch ? Number(capacityMatch[1]) : undefined,
      handledLocally: true,
    };
  }

  if (adds && /\b(teacher|faculty|professor|instructor)\b/.test(lower)) {
    const teacherName = matchName(text, ['called', 'named', 'teacher', 'faculty', 'professor']);
    if (!teacherName) {
      return localReply('Who should I add? For example: “add a teacher named Dr. Rahman with initial DR and priority 2”.');
    }
    const initial = text.match(/\binitials?\s*(?:is|:)?\s*([A-Za-z0-9]{1,8})\b/i)?.[1];
    const priority = text.match(/\bpriority\s*(?:of|:)?\s*(\d+)/i)?.[1];
    return {
      type: 'addTeacher',
      teacherName,
      teacherInitial: initial,
      priority: priority ? Number(priority) : undefined,
      handledLocally: true,
    };
  }

  if (adds && /\b(level[\s-]?term|batch|cohort)\b/.test(lower)) {
    const batchName = matchName(text, ['called', 'named', 'level-term', 'level term', 'batch', 'cohort']);
    if (!batchName) {
      return localReply('What should the level-term be called? For example: “add a level-term called L5T1 with 50 students”.');
    }
    const students = text.match(/(\d+)\s*students?/i)?.[1];
    return {
      type: 'addBatch',
      batchName,
      studentCount: students ? Number(students) : undefined,
      handledLocally: true,
    };
  }

  if (adds && /\b(course|class|subject)\b/.test(lower)) {
    const courseCode = courseCodeFromText(text);
    const head = text.split(',')[0] ?? text;
    const placement = head.match(/\bfor\s+(.+?)\s+in\s+(.+?)\s+for\s+(.+)$/i);
    const commaParts = text.split(',').slice(1);
    const typeFromComma = commaParts.find((part) => COURSE_TYPES.includes(part.trim().toLowerCase() as CourseType));
    const sessions = text.match(/\b(\d+)\s*(?:x|sessions?|times?)\b/i)?.[1];
    const duration = text.match(/\b(\d+)\s*slots?\b/i)?.[1];

    if (!courseCode || !placement) {
      return localReply(
        'Tell me the course code, teacher, room and level-term, for example: “add course ICE 3143 for AKP in Lab 305 for L3T2, lab, 1 session of 2 slots”.',
      );
    }

    return {
      type: 'addCourse',
      courseCode,
      teacherName: placement[1].trim(),
      roomName: placement[2].trim(),
      batchName: placement[3].trim(),
      courseType: typeFromComma
        ? (typeFromComma.trim().toLowerCase() as CourseType)
        : courseTypeFromText(lower),
      sessionsPerWeek: sessions ? Number(sessions) : undefined,
      durationSlots: duration ? Number(duration) : undefined,
      handledLocally: true,
    };
  }

  if (/\b(delete|remove|drop)\b/.test(lower) && /\b(course|class|subject)\b/.test(lower)) {
    const courseCode = courseCodeFromText(text);
    if (!courseCode) {
      return localReply(
        state.courses.length > 0
          ? `Which course should I delete? Existing codes: ${state.courses.slice(0, 8).map((course) => course.code).join(', ')}.`
          : 'There are no courses to delete.',
      );
    }
    return { type: 'deleteCourse', courseCode, handledLocally: true };
  }

  if (/\b(move|reschedule|shift)\b/.test(lower)) {
    const courseCode = courseCodeFromText(text);
    const day = state.days.find((candidate) => lower.includes(candidate.toLowerCase()));
    const startSlotIndex = slotIndexFromText(lower, state);
    if (!courseCode || !day || startSlotIndex === null) {
      const options = state.slots.map((slot, index) => `${index + 1}) ${slot.label}`).join(', ');
      return localReply(
        `To move a class tell me the course, day and slot number, for example: “move ICE 3143 to Monday slot 2”. Days: ${state.days.join(', ')}. Slots: ${options}.`,
      );
    }
    return { type: 'moveClass', courseCode, day, startSlotIndex, handledLocally: true };
  }

  if (/\b(routine|schedule|timetable)\b/.test(lower) && /\b(help|how|what)\b/.test(lower)) {
    return localReply(LOCAL_COMMAND_HELP);
  }

  if (/\b(unscheduled|not scheduled|could not be placed|couldn't be placed)\b/.test(lower)) {
    if (state.unscheduled.length === 0) {
      return localReply('Nothing is unscheduled: every session of every course is placed in the routine.');
    }
    const codes = state.unscheduled
      .slice(0, 10)
      .map((item) => `${item.course.code} (session #${item.sessionIndex}: ${item.reason})`);
    return localReply(
      `${state.unscheduled.length} session(s) could not be placed:\n${codes.join('\n')}\n\nAdd rooms or time slots, or relax preferences, then generate again.`,
    );
  }

  return null;
}
