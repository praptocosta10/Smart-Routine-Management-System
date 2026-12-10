import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runChatAction } from '../src/chat/commands';
import type { ChatAction } from '../src/chat/types';
import { assertProjectState } from '../src/db/validateProjectState';
import { UNIVERSITY_SAMPLE_PROJECT } from '../src/data/sampleData';
import type { ProjectState } from '../src/types';

const baseState: ProjectState = {
  title: 'Chat Test Project',
  days: ['Saturday', 'Sunday'],
  slots: [
    { id: 's1', label: '08:30 - 09:30', group: 'morning' },
    { id: 's2', label: '09:30 - 10:30', group: 'morning' },
  ],
  rooms: [
    { id: 'rm-a', name: 'Room A', type: 'Theory', capacity: 40 },
    { id: 'rm-b', name: 'Room B', type: 'Theory', capacity: 40 },
  ],
  batches: [
    { id: 'b-a', name: 'L1T1', studentCount: 30 },
    { id: 'b-b', name: 'L1T2', studentCount: 30 },
  ],
  teachers: [{ id: 't-a', name: 'Alice Khan', initial: 'AK', priority: 1, prefs: [] }],
  courses: [
    {
      id: 'c-a',
      code: 'ICE 101',
      title: 'Introduction',
      teacherId: 't-a',
      roomId: 'rm-a',
      batchId: 'b-a',
      type: 'theory',
      sessionsPerWeek: 1,
      durationSlots: 1,
    },
    {
      id: 'c-b',
      code: 'ICE 102',
      title: 'Lab Work',
      teacherId: 't-a',
      roomId: 'rm-b',
      batchId: 'b-b',
      type: 'lab',
      sessionsPerWeek: 1,
      durationSlots: 1,
    },
  ],
  routine: [
    { id: 'r-a', courseId: 'c-a', day: 'Saturday', startSlotIndex: 0, durationSlots: 1 },
    { id: 'r-b', courseId: 'c-b', day: 'Sunday', startSlotIndex: 0, durationSlots: 1 },
  ],
  unscheduled: [],
};

function apply(state: ProjectState, action: ChatAction): ProjectState {
  const result = runChatAction(state, action);
  assert.ok(result.nextState, `expected ${action.type} to change the project: ${result.reply}`);
  assertProjectState(result.nextState);
  return result.nextState;
}

test('generate places sessions and opens the routine tab', () => {
  const result = runChatAction(UNIVERSITY_SAMPLE_PROJECT, { type: 'generate' });
  assert.ok(result.nextState);
  assertProjectState(result.nextState);
  assert.ok(result.nextState.routine.length > 0);
  assert.equal(result.tab, 'routine');
  assert.match(result.reply, /Generated the routine/);
});

test('clearRoutine keeps the setup and empties the schedule', () => {
  const next = apply(baseState, { type: 'clearRoutine' });
  assert.equal(next.routine.length, 0);
  assert.equal(next.unscheduled.length, 0);
  assert.equal(next.courses.length, 2);
  assert.equal(next.rooms.length, 2);
});

test('resetProject returns the starter setup', () => {
  const next = apply(baseState, { type: 'resetProject' });
  assert.equal(next.rooms.length, 0);
  assert.equal(next.teachers.length, 0);
  assert.equal(next.courses.length, 0);
  assert.equal(next.routine.length, 0);
});

test('loadPreset replaces the project with the high-school preset', () => {
  const next = apply(baseState, { type: 'loadPreset', preset: 'highschool' });
  assert.equal(next.title, 'Springfield Academy High School Timetable');
  assert.equal(next.days[0], 'Monday');
});

test('addRoom appends a room with type and capacity', () => {
  const next = apply(baseState, { type: 'addRoom', roomName: 'Room 501', capacity: 45 });
  const room = next.rooms.find((item) => item.name === 'Room 501');
  assert.ok(room);
  assert.equal(room.type, 'Theory');
  assert.equal(room.capacity, 45);
  assert.equal(next.rooms.length, 3);
});

test('addTeacher derives the initial and records the priority', () => {
  const next = apply(baseState, { type: 'addTeacher', teacherName: 'Bob Smith', priority: 3 });
  const teacher = next.teachers.find((item) => item.name === 'Bob Smith');
  assert.ok(teacher);
  assert.equal(teacher.initial, 'BS');
  assert.equal(teacher.priority, 3);
  assert.deepEqual(teacher.prefs, []);
});

test('addBatch adds a level-term with its student count', () => {
  const next = apply(baseState, { type: 'addBatch', batchName: 'L2T1', studentCount: 42 });
  const batch = next.batches.find((item) => item.name === 'L2T1');
  assert.ok(batch);
  assert.equal(batch.studentCount, 42);
});

test('addCourse resolves teacher, room and level-term by name', () => {
  const next = apply(baseState, {
    type: 'addCourse',
    courseCode: 'ICE 201',
    teacherName: 'Alice Khan',
    roomName: 'Room A',
    batchName: 'L1T1',
    courseType: 'lab',
    sessionsPerWeek: 1,
    durationSlots: 2,
  });
  const course = next.courses.find((item) => item.code === 'ICE 201');
  assert.ok(course);
  assert.equal(course.teacherId, 't-a');
  assert.equal(course.roomId, 'rm-a');
  assert.equal(course.batchId, 'b-a');
  assert.equal(course.type, 'lab');
  assert.equal(course.durationSlots, 2);
});

test('addCourse refuses an unknown teacher without changing the project', () => {
  const result = runChatAction(baseState, {
    type: 'addCourse',
    courseCode: 'ICE 202',
    teacherName: 'Nobody',
    roomName: 'Room A',
    batchName: 'L1T1',
  });
  assert.equal(result.nextState, undefined);
  assert.match(result.reply, /Nobody/);
  assert.match(result.reply, /Nothing was added/);
});

test('deleteCourse also removes its scheduled and unscheduled sessions', () => {
  const stateWithUnscheduled: ProjectState = {
    ...baseState,
    unscheduled: [{ course: baseState.courses[1], sessionIndex: 1, reason: 'Test conflict' }],
  };
  const next = apply(stateWithUnscheduled, { type: 'deleteCourse', courseCode: 'ICE 102' });
  assert.equal(next.courses.some((course) => course.code === 'ICE 102'), false);
  assert.equal(next.routine.some((entry) => entry.courseId === 'c-b'), false);
  assert.equal(next.unscheduled.length, 0);
  assert.equal(next.routine.length, 1);
});

test('moveClass refuses a clashing slot and leaves the schedule alone', () => {
  const result = runChatAction(baseState, {
    type: 'moveClass',
    courseCode: 'ICE 102',
    day: 'Saturday',
    startSlotIndex: 0,
  });
  assert.equal(result.nextState, undefined);
  assert.match(result.reply, /Teacher conflict/);
});

test('moveClass moves a free slot and marks it as a manual override', () => {
  const next = apply(baseState, {
    type: 'moveClass',
    courseCode: 'ICE 102',
    day: 'Sunday',
    startSlotIndex: 1,
  });
  const entry = next.routine.find((item) => item.courseId === 'c-b');
  assert.ok(entry);
  assert.equal(entry.day, 'Sunday');
  assert.equal(entry.startSlotIndex, 1);
  assert.equal(entry.isManualOverride, true);
});

test('moveClass explains that an unscheduled course has to be generated first', () => {
  const state = { ...baseState, routine: [], unscheduled: [] };
  const result = runChatAction(state, {
    type: 'moveClass',
    courseCode: 'ICE 101',
    day: 'Saturday',
    startSlotIndex: 1,
  });
  assert.equal(result.nextState, undefined);
  assert.match(result.reply, /has no scheduled session/);
});

test('reply passes the assistant message through unchanged', () => {
  const result = runChatAction(baseState, { type: 'reply', message: 'There are 2 scheduled sessions.' });
  assert.equal(result.nextState, undefined);
  assert.equal(result.reply, 'There are 2 scheduled sessions.');
});
