import { ProjectState, Teacher, TeacherPreference } from '../types';

/**
 * Slot booking rule: one day + time slot + room belongs to a single teacher. The first teacher who books
 * it keeps it; later bookings of the same key are rejected. A teacher's preferred slots all reserve the
 * room selected in `teacher.prefRoomId`, so the room part of the key is per teacher.
 */
export interface SlotBooking {
  teacherId: string;
  teacherInitial: string;
  teacherName: string;
  day: string;
  slotIndex: number;
  slotLabel: string;
  roomId: string;
  roomName: string;
}

export interface BookingConflict {
  teacher: Teacher;
  owner: SlotBooking;
}

export interface SkippedBooking {
  teacherInitial: string;
  teacherName: string;
  day: string;
  slotLabel: string;
  roomName: string;
  keptBy: string;
}

export function bookingKey(day: string, slotIndex: number, roomId: string): string {
  return `${day}|${slotIndex}|${roomId}`;
}

function arrayOf<T>(value: T[] | undefined): T[] {
  return Array.isArray(value) ? value : [];
}

function slotLabelOf(state: ProjectState, slotIndex: number): string {
  return state.slots[slotIndex]?.label ?? `Slot ${slotIndex + 1}`;
}

/** The room a teacher's preferred slots reserve, when that room still exists. */
export function effectiveBookingRoomId(state: ProjectState, teacher: Teacher): string | undefined {
  if (!teacher.prefRoomId) return undefined;
  return arrayOf(state.rooms).some((room) => room.id === teacher.prefRoomId)
    ? teacher.prefRoomId
    : undefined;
}

/** Index of every booked (day, slot, room) key. First booking wins, so later duplicates never appear. */
export function buildBookingIndex(state: ProjectState): Map<string, SlotBooking> {
  const index = new Map<string, SlotBooking>();
  const days = arrayOf(state.days);
  const slots = arrayOf(state.slots);
  const rooms = arrayOf(state.rooms);

  for (const teacher of arrayOf(state.teachers)) {
    if (!teacher || !teacher.prefRoomId) continue;
    const room = rooms.find((candidate) => candidate.id === teacher.prefRoomId);
    if (!room) continue;

    for (const preference of arrayOf(teacher.prefs)) {
      if (
        !preference ||
        !Number.isInteger(preference.slotIndex) ||
        !days.includes(preference.day) ||
        !slots[preference.slotIndex]
      ) {
        continue;
      }
      const key = bookingKey(preference.day, preference.slotIndex, room.id);
      if (index.has(key)) continue;
      index.set(key, {
        teacherId: teacher.id,
        teacherInitial: teacher.initial,
        teacherName: teacher.name,
        day: preference.day,
        slotIndex: preference.slotIndex,
        slotLabel: slotLabelOf(state, preference.slotIndex),
        roomId: room.id,
        roomName: room.name,
      });
    }
  }

  return index;
}

/** Message shown when a teacher clicks a cell another teacher already holds. */
export function slotBookingAlert(booking: SlotBooking): string {
  const owner = booking.teacherInitial || booking.teacherName;
  return `This slot is already booked by ${owner} (${booking.day}, ${booking.slotLabel}, ${booking.roomName}). Please choose another slot.`;
}

/**
 * Keeps the first booking of every (day, slot, room) key and drops the conflicting later ones, preserving
 * each teacher's preference order (so choice numbers stay 1, 2, 3 …). Used by load, import, presets and chat.
 */
export function sanitizeSlotBookings(state: ProjectState): {
  state: ProjectState;
  skipped: SkippedBooking[];
} {
  const days = arrayOf(state.days);
  const slots = arrayOf(state.slots);
  const rooms = arrayOf(state.rooms);
  const claimed = new Map<string, SlotBooking>();
  const skipped: SkippedBooking[] = [];
  let changed = false;

  const teachers = arrayOf(state.teachers).map((teacher) => {
    const room = teacher.prefRoomId
      ? rooms.find((candidate) => candidate.id === teacher.prefRoomId)
      : undefined;
    if (teacher.prefRoomId && !room) changed = true;

    const kept: TeacherPreference[] = [];
    const seen = new Set<string>();

    for (const preference of arrayOf(teacher.prefs)) {
      if (
        !preference ||
        !Number.isInteger(preference.slotIndex) ||
        !days.includes(preference.day) ||
        !slots[preference.slotIndex]
      ) {
        changed = true;
        continue;
      }

      const preferenceKey = `${preference.day}|${preference.slotIndex}`;
      if (seen.has(preferenceKey)) {
        changed = true;
        continue;
      }
      seen.add(preferenceKey);

      if (room) {
        const key = bookingKey(preference.day, preference.slotIndex, room.id);
        const owner = claimed.get(key);
        if (owner && owner.teacherId !== teacher.id) {
          changed = true;
          skipped.push({
            teacherInitial: teacher.initial,
            teacherName: teacher.name,
            day: preference.day,
            slotLabel: slotLabelOf(state, preference.slotIndex),
            roomName: room.name,
            keptBy: owner.teacherInitial || owner.teacherName,
          });
          continue;
        }
        if (!owner) {
          claimed.set(key, {
            teacherId: teacher.id,
            teacherInitial: teacher.initial,
            teacherName: teacher.name,
            day: preference.day,
            slotIndex: preference.slotIndex,
            slotLabel: slotLabelOf(state, preference.slotIndex),
            roomId: room.id,
            roomName: room.name,
          });
        }
      }

      kept.push({ day: preference.day, slotIndex: preference.slotIndex });
    }

    return { ...teacher, prefRoomId: room ? room.id : undefined, prefs: kept };
  });

  if (!changed) return { state, skipped };
  return { state: { ...state, teachers }, skipped };
}

/** Every duplicate booking in the state, in teacher order. Throwing on these during a save keeps the rule. */
export function listBookingConflicts(state: ProjectState): BookingConflict[] {
  const days = arrayOf(state.days);
  const slots = arrayOf(state.slots);
  const rooms = arrayOf(state.rooms);
  const claimed = new Map<string, SlotBooking>();
  const conflicts: BookingConflict[] = [];

  for (const teacher of arrayOf(state.teachers)) {
    if (!teacher || !teacher.prefRoomId) continue;
    const room = rooms.find((candidate) => candidate.id === teacher.prefRoomId);
    if (!room) continue;

    for (const preference of arrayOf(teacher.prefs)) {
      if (
        !preference ||
        !Number.isInteger(preference.slotIndex) ||
        !days.includes(preference.day) ||
        !slots[preference.slotIndex]
      ) {
        continue;
      }
      const key = bookingKey(preference.day, preference.slotIndex, room.id);
      const owner = claimed.get(key);
      if (owner) {
        if (owner.teacherId !== teacher.id) conflicts.push({ teacher, owner });
        continue;
      }
      claimed.set(key, {
        teacherId: teacher.id,
        teacherInitial: teacher.initial,
        teacherName: teacher.name,
        day: preference.day,
        slotIndex: preference.slotIndex,
        slotLabel: slotLabelOf(state, preference.slotIndex),
        roomId: room.id,
        roomName: room.name,
      });
    }
  }

  return conflicts;
}

export function describeConflict(conflict: BookingConflict): string {
  const teacherName = conflict.teacher.initial || conflict.teacher.name;
  const ownerName = conflict.owner.teacherInitial || conflict.owner.teacherName;
  return `Slot booking conflict: ${teacherName} books ${conflict.owner.day}, ${conflict.owner.slotLabel}, ${conflict.owner.roomName}, which is already booked by ${ownerName}.`;
}

export function describeSkippedBookings(skipped: SkippedBooking[]): string {
  if (skipped.length === 0) return '';
  const examples = skipped
    .slice(0, 3)
    .map(
      (item) =>
        `${item.teacherInitial || item.teacherName}: ${item.day}, ${item.slotLabel}, ${item.roomName} (kept by ${item.keptBy})`,
    );
  const more = skipped.length > 3 ? ` and ${skipped.length - 3} more` : '';
  return `${skipped.length} slot booking${skipped.length === 1 ? '' : 's'} skipped because the slot was already booked — ${examples.join('; ')}${more}.`;
}
