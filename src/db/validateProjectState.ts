import { ProjectState } from '../types';
import { describeConflict, listBookingConflicts } from '../utils/slotBooking';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, field: string): asserts value is string {
  if (typeof value !== 'string') {
    throw new Error(`${field} must be a string.`);
  }
}

function requireInteger(value: unknown, field: string, minimum = 0): asserts value is number {
  if (!Number.isInteger(value) || Number(value) < minimum) {
    throw new Error(`${field} must be an integer greater than or equal to ${minimum}.`);
  }
}

function assertUnique(values: string[], field: string): void {
  if (new Set(values).size !== values.length) {
    throw new Error(`${field} values must be unique.`);
  }
}

export function assertProjectState(value: unknown): asserts value is ProjectState {
  if (!isRecord(value)) throw new Error('Project state must be an object.');
  requireString(value.title, 'title');

  const arrayFields = [
    'days',
    'slots',
    'rooms',
    'batches',
    'teachers',
    'courses',
    'routine',
    'unscheduled',
  ] as const;
  for (const field of arrayFields) {
    if (!Array.isArray(value[field])) throw new Error(`${field} must be an array.`);
  }

  const state = value as unknown as ProjectState;
  state.days.forEach((day, index) => requireString(day, `days[${index}]`));
  assertUnique(state.days, 'Day');

  state.slots.forEach((slot, index) => {
    if (!isRecord(slot)) throw new Error(`slots[${index}] must be an object.`);
    requireString(slot.id, `slots[${index}].id`);
    requireString(slot.label, `slots[${index}].label`);
    if (slot.group !== 'morning' && slot.group !== 'afternoon') {
      throw new Error(`slots[${index}].group is invalid.`);
    }
    if (slot.isBreak !== undefined && typeof slot.isBreak !== 'boolean') {
      throw new Error(`slots[${index}].isBreak must be a boolean.`);
    }
  });
  assertUnique(state.slots.map((slot) => slot.id), 'Time-slot ID');

  const idsFor = <T extends { id: string }>(items: T[], field: string) => {
    items.forEach((item, index) => {
      if (!isRecord(item)) throw new Error(`${field}[${index}] must be an object.`);
      requireString(item.id, `${field}[${index}].id`);
    });
    const ids = items.map((item) => item.id);
    assertUnique(ids, `${field} ID`);
    return new Set(ids);
  };

  const roomIds = idsFor(state.rooms, 'rooms');
  state.rooms.forEach((room, index) => {
    requireString(room.name, `rooms[${index}].name`);
    requireString(room.type, `rooms[${index}].type`);
    if (!['Theory', 'Lab', 'Tutorial', 'Auditorium', 'Other'].includes(room.type)) {
      throw new Error(`rooms[${index}].type is invalid.`);
    }
    if (room.capacity !== undefined) requireInteger(room.capacity, `rooms[${index}].capacity`);
  });

  const batchIds = idsFor(state.batches, 'batches');
  state.batches.forEach((batch, index) => {
    requireString(batch.name, `batches[${index}].name`);
    if (batch.department !== undefined) {
      requireString(batch.department, `batches[${index}].department`);
    }
    if (batch.studentCount !== undefined) {
      requireInteger(batch.studentCount, `batches[${index}].studentCount`);
    }
  });

  const teacherIds = idsFor(state.teachers, 'teachers');
  state.teachers.forEach((teacher, index) => {
    requireString(teacher.name, `teachers[${index}].name`);
    requireString(teacher.initial, `teachers[${index}].initial`);
    requireInteger(teacher.priority, `teachers[${index}].priority`);
    if (teacher.email !== undefined) requireString(teacher.email, `teachers[${index}].email`);
    if (teacher.maxClassesPerDay !== undefined) {
      requireInteger(teacher.maxClassesPerDay, `teachers[${index}].maxClassesPerDay`);
    }
    if (teacher.prefRoomId !== undefined) {
      requireString(teacher.prefRoomId, `teachers[${index}].prefRoomId`);
      if (!roomIds.has(teacher.prefRoomId)) {
        throw new Error(`teachers[${index}] books preferred slots in unknown room ${teacher.prefRoomId}.`);
      }
    }
    if (!Array.isArray(teacher.prefs)) throw new Error(`teachers[${index}].prefs must be an array.`);
    const preferenceKeys = new Set<string>();
    teacher.prefs.forEach((preference, preferenceIndex) => {
      if (!isRecord(preference)) {
        throw new Error(`teachers[${index}].prefs[${preferenceIndex}] must be an object.`);
      }
      requireString(preference.day, `teachers[${index}].prefs[${preferenceIndex}].day`);
      requireInteger(preference.slotIndex, `teachers[${index}].prefs[${preferenceIndex}].slotIndex`);
      if (!state.days.includes(preference.day) || !state.slots[preference.slotIndex]) {
        throw new Error(`teachers[${index}] has a preference for an unknown day or time slot.`);
      }
      const key = `${preference.day}:${preference.slotIndex}`;
      if (preferenceKeys.has(key)) {
        throw new Error(`teachers[${index}] contains a duplicate time-slot preference.`);
      }
      preferenceKeys.add(key);
    });
  });

  // The slot booking rule is enforced on every write, not only in the UI: a day + time slot + room can
  // belong to only one teacher.
  const bookingConflicts = listBookingConflicts(state);
  if (bookingConflicts.length > 0) {
    throw new Error(describeConflict(bookingConflicts[0]));
  }

  const courseIds = idsFor(state.courses, 'courses');
  state.courses.forEach((course, index) => {
    for (const field of ['code', 'title', 'teacherId', 'roomId', 'batchId', 'type'] as const) {
      requireString(course[field], `courses[${index}].${field}`);
    }
    requireInteger(course.sessionsPerWeek, `courses[${index}].sessionsPerWeek`, 1);
    requireInteger(course.durationSlots, `courses[${index}].durationSlots`, 1);
    if (course.color !== undefined) requireString(course.color, `courses[${index}].color`);
    if (!['theory', 'lab', 'tutorial', 'project', 'other'].includes(course.type)) {
      throw new Error(`courses[${index}].type is invalid.`);
    }
    if (!teacherIds.has(course.teacherId)) {
      throw new Error(`Course ${course.id} refers to unknown teacher ${course.teacherId}.`);
    }
    if (!roomIds.has(course.roomId)) {
      throw new Error(`Course ${course.id} refers to unknown room ${course.roomId}.`);
    }
    if (!batchIds.has(course.batchId)) {
      throw new Error(`Course ${course.id} refers to unknown batch ${course.batchId}.`);
    }
  });

  state.routine.forEach((entry, index) => {
    requireString(entry.id, `routine[${index}].id`);
  });
  assertUnique(state.routine.map((entry) => entry.id), 'Routine entry ID');
  state.routine.forEach((entry, index) => {
    requireString(entry.courseId, `routine[${index}].courseId`);
    requireString(entry.day, `routine[${index}].day`);
    requireInteger(entry.startSlotIndex, `routine[${index}].startSlotIndex`);
    requireInteger(entry.durationSlots, `routine[${index}].durationSlots`, 1);
    if (entry.isManualOverride !== undefined && typeof entry.isManualOverride !== 'boolean') {
      throw new Error(`routine[${index}].isManualOverride must be a boolean.`);
    }
    if (!courseIds.has(entry.courseId)) {
      throw new Error(`Routine entry ${entry.id} refers to unknown course ${entry.courseId}.`);
    }
    if (!state.days.includes(entry.day) || !state.slots[entry.startSlotIndex]) {
      throw new Error(`Routine entry ${entry.id} refers to an unknown day or time slot.`);
    }
  });

  state.unscheduled.forEach((item, index) => {
    if (!isRecord(item) || !isRecord(item.course)) {
      throw new Error(`unscheduled[${index}] must include a course object.`);
    }
    requireString(item.course.id, `unscheduled[${index}].course.id`);
    requireInteger(item.sessionIndex, `unscheduled[${index}].sessionIndex`);
    requireString(item.reason, `unscheduled[${index}].reason`);
    if (!courseIds.has(item.course.id)) {
      throw new Error(`Unscheduled session refers to unknown course ${item.course.id}.`);
    }
  });
}
