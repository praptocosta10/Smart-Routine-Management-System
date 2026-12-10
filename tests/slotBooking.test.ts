import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertProjectState } from '../src/db/validateProjectState';
import { solveRoutine, validateMove } from '../src/utils/solver';
import {
  buildBookingIndex,
  describeSkippedBookings,
  listBookingConflicts,
  sanitizeSlotBookings,
  slotBookingAlert,
} from '../src/utils/slotBooking';
import type { ProjectState } from '../src/types';

function bookingProject(): ProjectState {
  return {
    title: 'Booking Test',
    days: ['Saturday', 'Sunday'],
    slots: [
      { id: 's1', label: '08:20 - 09:50', group: 'morning' },
      { id: 's2', label: '09:50 - 11:20', group: 'morning' },
    ],
    rooms: [
      { id: 'r1', name: 'Room 1', type: 'Theory' },
      { id: 'r2', name: 'Room 2', type: 'Theory' },
    ],
    batches: [{ id: 'b1', name: 'L1T1' }],
    teachers: [
      {
        id: 't1',
        name: 'M. A. H. Khan',
        initial: 'MAH',
        priority: 1,
        prefRoomId: 'r1',
        prefs: [{ day: 'Saturday', slotIndex: 0 }],
      },
      {
        id: 't2',
        name: 'S. A. Mia',
        initial: 'SAM',
        priority: 2,
        prefRoomId: 'r1',
        prefs: [
          { day: 'Saturday', slotIndex: 0 },
          { day: 'Saturday', slotIndex: 1 },
        ],
      },
    ],
    courses: [],
    routine: [],
    unscheduled: [],
  };
}

test('the first booking of a day + slot + room wins and a later one is skipped', () => {
  const state = bookingProject();

  assert.equal(buildBookingIndex(state).get('Saturday|0|r1')?.teacherId, 't1');
  assert.equal(listBookingConflicts(state).length, 1);
  assert.throws(() => assertProjectState(state), /already booked by MAH/);

  const { state: cleaned, skipped } = sanitizeSlotBookings(state);
  assert.equal(skipped.length, 1);
  assert.match(describeSkippedBookings(skipped), /SAM: Saturday, 08:20 - 09:50, Room 1 \(kept by MAH\)/);
  // The conflict is dropped and the remaining choice keeps the first position (renumbered to 1).
  assert.deepEqual(
    cleaned.teachers.find((teacher) => teacher.id === 't2')?.prefs,
    [{ day: 'Saturday', slotIndex: 1 }],
  );
  assert.doesNotThrow(() => assertProjectState(cleaned));
});

test('same slot in a different room is a separate booking', () => {
  const state = bookingProject();
  state.teachers[1].prefRoomId = 'r2';

  assert.equal(listBookingConflicts(state).length, 0);
  assert.doesNotThrow(() => assertProjectState(state));
  assert.equal(sanitizeSlotBookings(state).skipped.length, 0);
});

test('a booking room that no longer exists is cleared instead of blocking the save', () => {
  const state = bookingProject();
  state.teachers[1].prefRoomId = 'deleted-room';

  const { state: cleaned, skipped } = sanitizeSlotBookings(state);
  assert.equal(skipped.length, 0);
  assert.equal(cleaned.teachers[1].prefRoomId, undefined);
  assert.equal(cleaned.teachers[1].prefs.length, 2);
  assert.doesNotThrow(() => assertProjectState(cleaned));
});

test('the alert message names the owner, day, slot and room', () => {
  const booking = buildBookingIndex(bookingProject()).get('Saturday|0|r1');
  assert.ok(booking);
  assert.equal(
    slotBookingAlert(booking),
    'This slot is already booked by MAH (Saturday, 08:20 - 09:50, Room 1). Please choose another slot.',
  );
});

test('the solver will not put another teacher in a booked room + slot', () => {
  const state = bookingProject();
  state.courses = [
    {
      id: 'c1',
      code: 'ICE 1001',
      title: 'Foundations',
      teacherId: 't2',
      roomId: 'r1',
      batchId: 'b1',
      type: 'theory',
      sessionsPerWeek: 1,
      durationSlots: 1,
    },
  ];

  const { routine, unscheduled } = solveRoutine(state);
  assert.equal(unscheduled.length, 0);
  assert.equal(routine.length, 1);
  // Saturday's first slot is booked by MAH, so the class goes to the teacher's other preference.
  assert.equal(`${routine[0].day}|${routine[0].startSlotIndex}`, 'Saturday|1');
});

test('a manual move into another teacher’s booked slot is refused', () => {
  const state = bookingProject();
  state.courses = [
    {
      id: 'c1',
      code: 'ICE 1001',
      title: 'Foundations',
      teacherId: 't2',
      roomId: 'r1',
      batchId: 'b1',
      type: 'theory',
      sessionsPerWeek: 1,
      durationSlots: 1,
    },
  ];
  state.routine = [{ id: 'rt1', courseId: 'c1', day: 'Sunday', startSlotIndex: 1, durationSlots: 1 }];

  const blocked = validateMove(state, 'rt1', 'Saturday', 0);
  assert.equal(blocked.valid, false);
  assert.match(blocked.conflictReason ?? '', /Slot booking conflict: MAH has booked Room 1/);

  const allowed = validateMove(state, 'rt1', 'Sunday', 0);
  assert.equal(allowed.valid, true);
});
