import type { ChatAction, ChatResult } from './types';
import type { Course, CourseType, ProjectState, Room } from '../types';
import { solveRoutine, validateMove } from '../utils/solver';
import { describeSkippedBookings, sanitizeSlotBookings } from '../utils/slotBooking';
import { HIGHSCHOOL_SAMPLE_PROJECT, UNIVERSITY_SAMPLE_PROJECT } from '../data/sampleData';

const ROOM_TYPES: Room['type'][] = ['Theory', 'Lab', 'Tutorial', 'Auditorium', 'Other'];
const COURSE_TYPES: CourseType[] = ['theory', 'lab', 'tutorial', 'project', 'other'];

/** Same defaults the header's "Clear All" button uses. */
const EMPTY_PROJECT: ProjectState = {
  title: 'New Academic Timetable',
  days: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday'],
  slots: [
    { id: 's1', label: '08:30 - 09:50', group: 'morning' },
    { id: 's2', label: '09:50 - 11:10', group: 'morning' },
    { id: 's3', label: '11:10 - 12:30', group: 'morning' },
    { id: 's4', label: '01:30 - 02:50', group: 'afternoon' },
    { id: 's5', label: '02:50 - 04:10', group: 'afternoon' },
  ],
  rooms: [],
  batches: [],
  teachers: [],
  courses: [],
  routine: [],
  unscheduled: [],
};

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function isRoomType(value: unknown): value is Room['type'] {
  return typeof value === 'string' && (ROOM_TYPES as string[]).includes(value);
}

function isCourseType(value: unknown): value is CourseType {
  return typeof value === 'string' && (COURSE_TYPES as string[]).includes(value);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function findRoom(state: ProjectState, name: string | undefined): Room | undefined {
  const target = normalize(name ?? '');
  if (!target) return undefined;
  return (
    state.rooms.find((room) => normalize(room.name) === target) ??
    state.rooms.find((room) => normalize(room.name).includes(target) || target.includes(normalize(room.name)))
  );
}

function findBatch(state: ProjectState, name: string | undefined) {
  const target = normalize(name ?? '');
  if (!target) return undefined;
  return (
    state.batches.find((batch) => normalize(batch.name) === target) ??
    state.batches.find((batch) => normalize(batch.name).includes(target) || target.includes(normalize(batch.name)))
  );
}

function findTeacher(state: ProjectState, name: string | undefined) {
  const target = normalize(name ?? '');
  if (!target) return undefined;
  return (
    state.teachers.find((teacher) => normalize(teacher.name) === target) ??
    state.teachers.find((teacher) => normalize(teacher.initial) === target) ??
    state.teachers.find(
      (teacher) =>
        normalize(teacher.name).includes(target) ||
        target.includes(normalize(teacher.name)) ||
        normalize(teacher.initial).includes(target),
    )
  );
}

function findCourse(state: ProjectState, code: string | undefined): Course | undefined {
  const target = normalize(code ?? '');
  if (!target) return undefined;
  return (
    state.courses.find((course) => normalize(course.code) === target) ??
    state.courses.find((course) => normalize(course.title) === target) ??
    state.courses.find(
      (course) => normalize(course.code).includes(target) || normalize(course.title).includes(target),
    )
  );
}

function describeUnscheduled(state: ProjectState): string {
  const counts = new Map<string, number>();
  state.unscheduled.forEach((item) => {
    counts.set(item.reason, (counts.get(item.reason) ?? 0) + 1);
  });
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([reason, count]) => `• ${reason} (${count})`)
    .join('\n');
}

export function runChatAction(state: ProjectState, action: ChatAction): ChatResult {
  switch (action.type) {
    case 'generate': {
      if (state.courses.length === 0) {
        return { reply: 'There are no courses yet. Add courses (or ask me to add one) before generating a routine.' };
      }
      const { state: bookingCleanState, skipped } = sanitizeSlotBookings(state);
      const { routine, unscheduled } = solveRoutine(bookingCleanState);
      const totalSessions = bookingCleanState.courses.reduce((sum, course) => sum + course.sessionsPerWeek, 0);
      const bookingNote = skipped.length > 0 ? `\n\n${describeSkippedBookings(skipped)}` : '';
      const reply =
        unscheduled.length > 0
          ? `Generated the routine: ${routine.length} of ${totalSessions} sessions placed, ${unscheduled.length} left unscheduled.\n\n${describeUnscheduled({ ...bookingCleanState, routine, unscheduled })}${bookingNote}`
          : `Generated the routine: all ${routine.length} sessions placed with no conflicts.${bookingNote}`;
      return {
        reply,
        nextState: { ...bookingCleanState, routine, unscheduled },
        tab: 'routine',
      };
    }

    case 'clearRoutine': {
      if (state.routine.length === 0 && state.unscheduled.length === 0) {
        return { reply: 'The routine is already empty, so nothing was changed.' };
      }
      return {
        reply: `Cleared the routine: removed ${state.routine.length} scheduled and ${state.unscheduled.length} unscheduled sessions. Days, slots, rooms, teachers and courses are untouched.`,
        nextState: { ...state, routine: [], unscheduled: [] },
        tab: 'routine',
      };
    }

    case 'resetProject': {
      return {
        reply: `Reset the project to the starter setup. Removed ${state.rooms.length} rooms, ${state.batches.length} level-terms, ${state.teachers.length} teachers and ${state.courses.length} courses.`,
        nextState: { ...EMPTY_PROJECT },
        tab: 'days',
      };
    }

    case 'loadPreset': {
      const preset = action.preset === 'highschool' ? HIGHSCHOOL_SAMPLE_PROJECT : UNIVERSITY_SAMPLE_PROJECT;
      const { state: presetState, skipped } = sanitizeSlotBookings(
        JSON.parse(JSON.stringify(preset)) as ProjectState,
      );
      const bookingNote = skipped.length > 0 ? `\n\n${describeSkippedBookings(skipped)}` : '';
      return {
        reply: `Loaded the ${action.preset === 'highschool' ? 'High School' : 'University CSE'} preset “${preset.title}”. Ask me to generate the routine when you are ready.${bookingNote}`,
        nextState: presetState,
        tab: 'routine',
      };
    }

    case 'addRoom': {
      const name = action.roomName?.trim();
      if (!name) {
        return { reply: 'What should the new room be called? For example: “Add a room called Room 501 with capacity 45”.' };
      }
      if (state.rooms.some((room) => normalize(room.name) === normalize(name))) {
        return { reply: `A room named “${name}” already exists, so nothing was added.` };
      }
      const room: Room = {
        id: makeId('rm'),
        name,
        type: isRoomType(action.roomType) ? action.roomType : 'Theory',
        capacity: clampInt(action.capacity, 1, 1000, 40),
      };
      return {
        reply: `Added ${room.name} (${room.type}, ${room.capacity} seats).`,
        nextState: { ...state, rooms: [...state.rooms, room] },
        tab: 'rooms',
      };
    }

    case 'addTeacher': {
      const name = action.teacherName?.trim();
      if (!name) {
        return { reply: 'What is the teacher’s name? For example: “Add a teacher named Dr. Rahman”.' };
      }
      const initial =
        action.teacherInitial?.trim().toUpperCase() ||
        name
          .split(/\s+/)
          .map((word) => word[0] ?? '')
          .join('')
          .slice(0, 4)
          .toUpperCase();
      if (
        state.teachers.some(
          (teacher) => normalize(teacher.name) === normalize(name) || normalize(teacher.initial) === normalize(initial),
        )
      ) {
        return { reply: `A teacher with the name or initial “${name}” (${initial}) already exists, so nothing was added.` };
      }
      return {
        reply: `Added ${name} (initial ${initial}, priority ${clampInt(action.priority, 1, 5, 2)}).`,
        nextState: {
          ...state,
          teachers: [
            ...state.teachers,
            {
              id: makeId('t'),
              name,
              initial,
              priority: clampInt(action.priority, 1, 5, 2),
              prefs: [],
            },
          ],
        },
        tab: 'teachers',
      };
    }

    case 'addBatch': {
      const name = action.batchName?.trim();
      if (!name) {
        return { reply: 'What should the level-term be called? For example: “Add a level-term called L3T1 with 55 students”.' };
      }
      if (state.batches.some((batch) => normalize(batch.name) === normalize(name))) {
        return { reply: `A level-term named “${name}” already exists, so nothing was added.` };
      }
      const studentCount = clampInt(action.studentCount, 0, 10000, 0);
      return {
        reply: `Added level-term ${name}${studentCount > 0 ? ` with ${studentCount} students` : ''}.`,
        nextState: {
          ...state,
          batches: [
            ...state.batches,
            { id: makeId('batch'), name, studentCount: studentCount > 0 ? studentCount : undefined },
          ],
        },
        tab: 'batches',
      };
    }

    case 'addCourse': {
      const code = action.courseCode?.trim();
      if (!code) {
        return { reply: 'What course code should I use? For example: “Add course ICE 3143 for AKP in Lab 305 for L3T2, 1 lab session of 2 slots”.' };
      }
      if (state.courses.some((course) => normalize(course.code) === normalize(code))) {
        return { reply: `A course with the code ${code} already exists, so nothing was added. Delete it first or use a different code.` };
      }
      const teacher = findTeacher(state, action.teacherName);
      if (!teacher) {
        return {
          reply: `I could not find a teacher named “${action.teacherName ?? ''}”. Add the teacher first (or use an existing name/initial), then ask again. Nothing was added.`,
        };
      }
      const room = findRoom(state, action.roomName);
      if (!room) {
        return {
          reply: `I could not find a room named “${action.roomName ?? ''}”. Add the room first (or use an existing name), then ask again. Nothing was added.`,
        };
      }
      const batch = findBatch(state, action.batchName);
      if (!batch) {
        return {
          reply: `I could not find a level-term named “${action.batchName ?? ''}”. Add it first (or use an existing name), then ask again. Nothing was added.`,
        };
      }
      const course: Course = {
        id: makeId('crs'),
        code,
        title: action.courseTitle?.trim() || code,
        teacherId: teacher.id,
        roomId: room.id,
        batchId: batch.id,
        type: isCourseType(action.courseType) ? action.courseType : 'theory',
        sessionsPerWeek: clampInt(action.sessionsPerWeek, 1, 5, 2),
        durationSlots: clampInt(action.durationSlots, 1, 3, 1),
      };
      return {
        reply: `Added ${course.code} for ${teacher.name} in ${room.name} with ${batch.name}: ${course.sessionsPerWeek}×/week, ${course.durationSlots} slot(s) each. Generate the routine to place it.`,
        nextState: { ...state, courses: [...state.courses, course] },
        tab: 'courses',
      };
    }

    case 'deleteCourse': {
      const course = findCourse(state, action.courseCode);
      if (!course) {
        return {
          reply: `I could not find a course matching “${action.courseCode ?? ''}”. Nothing was deleted.${
            state.courses.length > 0
              ? ` Existing codes include: ${state.courses.slice(0, 6).map((item) => item.code).join(', ')}.`
              : ''
          }`,
        };
      }
      const scheduled = state.routine.filter((entry) => entry.courseId === course.id).length;
      const unscheduled = state.unscheduled.filter((item) => item.course.id === course.id).length;
      return {
        reply: `Deleted ${course.code}${course.title !== course.code ? ` (${course.title})` : ''} and removed ${scheduled} scheduled session(s) plus ${unscheduled} unscheduled session(s) that referred to it.`,
        nextState: {
          ...state,
          courses: state.courses.filter((item) => item.id !== course.id),
          routine: state.routine.filter((entry) => entry.courseId !== course.id),
          unscheduled: state.unscheduled.filter((item) => item.course.id !== course.id),
        },
        tab: 'courses',
      };
    }

    case 'moveClass': {
      const course = findCourse(state, action.courseCode);
      if (!course) {
        return { reply: `I could not find a course matching “${action.courseCode ?? ''}”, so nothing was moved.` };
      }
      const entries = state.routine.filter((entry) => entry.courseId === course.id);
      if (entries.length === 0) {
        return {
          reply: `${course.code} has no scheduled session right now. Generate the routine first, then ask me to move it.`,
        };
      }
      const requestedDay = normalize(action.day ?? '');
      const day =
        state.days.find((candidate) => normalize(candidate) === requestedDay) ??
        state.days.find((candidate) => requestedDay.length > 0 && normalize(candidate).includes(requestedDay));
      if (!day) {
        return {
          reply: `“${action.day ?? ''}” is not one of the teaching days (${state.days.join(', ')}), so nothing was moved.`,
        };
      }
      const slotIndex = action.startSlotIndex;
      if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= state.slots.length) {
        const options = state.slots.map((slot, index) => `${index + 1}) ${slot.label}`).join(', ');
        return { reply: `I need a valid slot for ${course.code}. Available slots: ${options}. Nothing was moved.` };
      }
      const entry = entries[0];
      const validation = validateMove(state, entry.id, day, slotIndex);
      if (!validation.valid) {
        return { reply: `I did not move ${course.code}: ${validation.conflictReason ?? 'that slot is not available.'}` };
      }
      const sessionNote = entries.length > 1 ? ` (session 1 of ${entries.length} for this course)` : '';
      return {
        reply: `Moved ${course.code} to ${day}, ${state.slots[slotIndex].label}${sessionNote} and flagged it as a manual override.`,
        nextState: {
          ...state,
          routine: state.routine.map((item) =>
            item.id === entry.id
              ? { ...item, day, startSlotIndex: slotIndex, isManualOverride: true }
              : item,
          ),
        },
        tab: 'routine',
      };
    }

    case 'reply': {
      const message = action.message?.trim();
      return { reply: message || 'I am not sure how to help with that yet. Ask me to generate the routine, add a room, teacher, level-term or course, move or delete a class, or clear the project.' };
    }

    default:
      return { reply: 'I could not recognise that action, so nothing was changed.' };
  }
}
