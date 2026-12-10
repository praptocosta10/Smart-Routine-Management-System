import { Course, ProjectState, RoutineEntry, UnscheduledCourse } from '../types';
import { bookingKey, buildBookingIndex } from './slotBooking';

interface SlotOccupant {
  teacherId: string;
  roomId: string;
  batchId: string;
  courseId: string;
}

export function solveRoutine(state: ProjectState): {
  routine: RoutineEntry[];
  unscheduled: UnscheduledCourse[];
} {
  const { days, slots, teachers, courses } = state;
  if (!days.length || !slots.length || !courses.length) {
    return { routine: [], unscheduled: [] };
  }

  // Grid mapping: "day|slotIndex" => array of SlotOccupants
  const grid: Record<string, SlotOccupant[]> = {};

  const routine: RoutineEntry[] = [];
  const unscheduled: UnscheduledCourse[] = [];

  // Rooms booked by another teacher for a day + slot cannot host this teacher's class.
  const bookingIndex = buildBookingIndex(state);

  // Sort teachers by priority (1 is highest priority)
  const sortedTeachers = [...teachers].sort((a, b) => a.priority - b.priority);

  // Helper: check if a sequence of slots is free for teacher, room, and batch
  function isFree(
    day: string,
    startSlot: number,
    duration: number,
    teacherId: string,
    roomId: string,
    batchId: string
  ): boolean {
    if (startSlot + duration > slots.length) return false;
    const startGroup = slots[startSlot].group;

    for (let i = 0; i < duration; i++) {
      const slotIndex = startSlot + i;
      // Constraint: Do not cross morning/afternoon group boundaries
      if (slots[slotIndex].group !== startGroup) return false;

      // First come, first served: a day + slot + room belongs to the teacher who booked it.
      const booking = bookingIndex.get(bookingKey(day, slotIndex, roomId));
      if (booking && booking.teacherId !== teacherId) return false;

      const key = `${day}|${slotIndex}`;
      const occupants = grid[key];
      if (occupants) {
        for (const occ of occupants) {
          if (
            occ.teacherId === teacherId ||
            occ.roomId === roomId ||
            occ.batchId === batchId
          ) {
            return false;
          }
        }
      }
    }
    return true;
  }

  // Helper: place session on grid
  function placeSession(
    day: string,
    startSlot: number,
    duration: number,
    courseId: string,
    teacherId: string,
    roomId: string,
    batchId: string
  ): RoutineEntry {
    for (let i = 0; i < duration; i++) {
      const key = `${day}|${startSlot + i}`;
      if (!grid[key]) grid[key] = [];
      grid[key].push({ teacherId, roomId, batchId, courseId });
    }

    const entry: RoutineEntry = {
      id: `rt-${Math.random().toString(36).substring(2, 9)}`,
      courseId,
      day,
      startSlotIndex: startSlot,
      durationSlots: duration,
    };
    routine.push(entry);
    return entry;
  }

  // Process courses grouped by teacher priority
  for (const teacher of sortedTeachers) {
    const teacherCourses = courses.filter((c) => c.teacherId === teacher.id);

    for (const course of teacherCourses) {
      for (let s = 0; s < course.sessionsPerWeek; s++) {
        let placed = false;

        // Days already assigned to this course to encourage spreading across days
        const usedDaysForCourse = routine
          .filter((r) => r.courseId === course.id)
          .map((r) => r.day);

        // 1. Try teacher's explicit preferred slots
        if (teacher.prefs && teacher.prefs.length > 0) {
          for (const pref of teacher.prefs) {
            if (
              isFree(
                pref.day,
                pref.slotIndex,
                course.durationSlots,
                course.teacherId,
                course.roomId,
                course.batchId
              )
            ) {
              placeSession(
                pref.day,
                pref.slotIndex,
                course.durationSlots,
                course.id,
                course.teacherId,
                course.roomId,
                course.batchId
              );
              placed = true;
              break;
            }
          }
        }

        // 2. Try un-used days first for balance
        if (!placed) {
          const unusedDays = days.filter((d) => !usedDaysForCourse.includes(d));
          outerUnused: for (const day of unusedDays) {
            for (let slotIdx = 0; slotIdx < slots.length; slotIdx++) {
              if (
                isFree(
                  day,
                  slotIdx,
                  course.durationSlots,
                  course.teacherId,
                  course.roomId,
                  course.batchId
                )
              ) {
                placeSession(
                  day,
                  slotIdx,
                  course.durationSlots,
                  course.id,
                  course.teacherId,
                  course.roomId,
                  course.batchId
                );
                placed = true;
                break outerUnused;
              }
            }
          }
        }

        // 3. Fallback to any day
        if (!placed) {
          outerAny: for (const day of days) {
            for (let slotIdx = 0; slotIdx < slots.length; slotIdx++) {
              if (
                isFree(
                  day,
                  slotIdx,
                  course.durationSlots,
                  course.teacherId,
                  course.roomId,
                  course.batchId
                )
              ) {
                placeSession(
                  day,
                  slotIdx,
                  course.durationSlots,
                  course.id,
                  course.teacherId,
                  course.roomId,
                  course.batchId
                );
                placed = true;
                break outerAny;
              }
            }
          }
        }

        // 4. Record unscheduled if no valid slot found
        if (!placed) {
          unscheduled.push({
            course,
            sessionIndex: s + 1,
            reason: `No conflict-free ${course.durationSlots}-slot duration available for teacher, room, or level-term.`,
          });
        }
      }
    }
  }

  return { routine, unscheduled };
}

export function validateMove(
  state: ProjectState,
  entryIdToMove: string,
  newDay: string,
  newStartSlot: number
): { valid: boolean; conflictReason?: string } {
  const entry = state.routine.find((r) => r.id === entryIdToMove);
  if (!entry) return { valid: false, conflictReason: 'Routine entry not found' };

  const course = state.courses.find((c) => c.id === entry.courseId);
  if (!course) return { valid: false, conflictReason: 'Course not found' };

  if (newStartSlot + entry.durationSlots > state.slots.length) {
    return {
      valid: false,
      conflictReason: `Class of ${entry.durationSlots} slot(s) exceeds the day schedule limits.`,
    };
  }

  // Check group boundary
  const startGroup = state.slots[newStartSlot].group;
  for (let i = 0; i < entry.durationSlots; i++) {
    if (state.slots[newStartSlot + i].group !== startGroup) {
      return {
        valid: false,
        conflictReason: 'Classes cannot span across morning/afternoon group boundaries.',
      };
    }
  }

  // A day + slot + room booked by another teacher cannot host this class either.
  const bookingIndex = buildBookingIndex(state);
  for (let i = 0; i < entry.durationSlots; i++) {
    const booking = bookingIndex.get(bookingKey(newDay, newStartSlot + i, course.roomId));
    if (booking && booking.teacherId !== course.teacherId) {
      return {
        valid: false,
        conflictReason: `Slot booking conflict: ${booking.teacherInitial || booking.teacherName} has booked ${booking.roomName} on ${newDay}, ${booking.slotLabel}.`,
      };
    }
  }

  // Check conflicts with other entries
  const otherEntries = state.routine.filter((r) => r.id !== entryIdToMove);

  for (let i = 0; i < entry.durationSlots; i++) {
    const slotIdx = newStartSlot + i;

    for (const other of otherEntries) {
      if (other.day !== newDay) continue;

      const otherCourse = state.courses.find((c) => c.id === other.courseId);
      if (!otherCourse) continue;

      const otherEnd = other.startSlotIndex + other.durationSlots;
      if (slotIdx >= other.startSlotIndex && slotIdx < otherEnd) {
        if (otherCourse.teacherId === course.teacherId) {
          const t = state.teachers.find((x) => x.id === course.teacherId);
          return {
            valid: false,
            conflictReason: `Teacher conflict: ${t?.name || 'Teacher'} is already teaching ${otherCourse.code} at this time.`,
          };
        }
        if (otherCourse.roomId === course.roomId) {
          const r = state.rooms.find((x) => x.id === course.roomId);
          return {
            valid: false,
            conflictReason: `Room conflict: ${r?.name || 'Room'} is already occupied by ${otherCourse.code}.`,
          };
        }
        if (otherCourse.batchId === course.batchId) {
          const b = state.batches.find((x) => x.id === course.batchId);
          return {
            valid: false,
            conflictReason: `Level-Term conflict: ${b?.name || 'Batch'} already has ${otherCourse.code} scheduled at this time.`,
          };
        }
      }
    }
  }

  return { valid: true };
}
