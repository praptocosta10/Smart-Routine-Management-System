import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runChatAction } from '../src/chat/commands';
import { parseLocalChatAction } from '../src/chat/localFallback';
import { createChatActionResolver } from '../src/chat/geminiResolver';
import { assertProjectState } from '../src/db/validateProjectState';
import { UNIVERSITY_SAMPLE_PROJECT } from '../src/data/sampleData';
import type { ProjectState } from '../src/types';

function emptyProject(): ProjectState {
  return {
    title: 'Local Parser Test',
    days: ['Saturday', 'Sunday'],
    slots: [
      { id: 's1', label: '08:20 - 09:50', group: 'morning' },
      { id: 's2', label: '09:50 - 11:20', group: 'morning' },
    ],
    rooms: [{ id: 'r1', name: 'Room 1', type: 'Theory' }],
    batches: [{ id: 'b1', name: 'L1T1' }],
    teachers: [{ id: 't1', name: 'A. K. Paul', initial: 'AKP', priority: 1, prefs: [] }],
    courses: [],
    routine: [],
    unscheduled: [],
  };
}

test('parses the documented commands into typed actions', () => {
  const state = emptyProject();

  assert.deepEqual(parseLocalChatAction('Generate a new routine', state), {
    type: 'generate',
    handledLocally: true,
  });
  assert.deepEqual(parseLocalChatAction('Add a room called Room 501 with capacity 45', state), {
    type: 'addRoom',
    roomName: 'Room 501',
    roomType: undefined,
    capacity: 45,
    handledLocally: true,
  });
  assert.deepEqual(parseLocalChatAction('add a lab called Lab 9 with 30 seats', state), {
    type: 'addRoom',
    roomName: 'Lab 9',
    roomType: 'Lab',
    capacity: 30,
    handledLocally: true,
  });
  assert.deepEqual(parseLocalChatAction('Add a teacher named Dr. Rahman with initial DR and priority 2', state), {
    type: 'addTeacher',
    teacherName: 'Dr. Rahman',
    teacherInitial: 'DR',
    priority: 2,
    handledLocally: true,
  });
  assert.deepEqual(parseLocalChatAction('Add a level-term called L5T1 with 50 students', state), {
    type: 'addBatch',
    batchName: 'L5T1',
    studentCount: 50,
    handledLocally: true,
  });
  assert.deepEqual(
    parseLocalChatAction('Add course ICE 3143 for AKP in Lab 305 for L3T2, lab, 1 session of 2 slots', state),
    {
      type: 'addCourse',
      courseCode: 'ICE 3143',
      teacherName: 'AKP',
      roomName: 'Lab 305',
      batchName: 'L3T2',
      courseType: 'lab',
      sessionsPerWeek: 1,
      durationSlots: 2,
      handledLocally: true,
    },
  );
  assert.deepEqual(parseLocalChatAction('Delete course ICE 3143', state), {
    type: 'deleteCourse',
    courseCode: 'ICE 3143',
    handledLocally: true,
  });
  assert.deepEqual(parseLocalChatAction('Move ICE 3143 to Monday slot 2', emptyProjectWithMonday()), {
    type: 'moveClass',
    courseCode: 'ICE 3143',
    day: 'Monday',
    startSlotIndex: 1,
    handledLocally: true,
  });
  assert.deepEqual(parseLocalChatAction('Clear the routine', state), {
    type: 'clearRoutine',
    handledLocally: true,
  });
  assert.deepEqual(parseLocalChatAction('Reset the whole project', state), {
    type: 'resetProject',
    handledLocally: true,
  });
});

function emptyProjectWithMonday(): ProjectState {
  const state = emptyProject();
  state.days = ['Saturday', 'Sunday', 'Monday'];
  return state;
}

test('never invents a change from a free-form message', () => {
  assert.equal(parseLocalChatAction('Make the timetable prettier somehow', emptyProject()), null);
  assert.equal(parseLocalChatAction('Why is my department so disorganized?', emptyProject()), null);
  // A missing name produces instructions, not a mutation.
  const action = parseLocalChatAction('add a room', emptyProject());
  assert.equal(action?.type, 'reply');
});

test('local actions apply through the normal command executor and stay valid', () => {
  let state = emptyProject();
  const steps = [
    'Add a room called Room 501 with capacity 45',
    'Add a teacher named Dr. Rahman with initial DR and priority 2',
    'Add a level-term called L5T1 with 50 students',
  ];

  for (const prompt of steps) {
    const action = parseLocalChatAction(prompt, state);
    assert.ok(action, prompt);
    assert.notEqual(action.type, 'reply', prompt);
    const result = runChatAction(state, action);
    assert.ok(result.nextState, prompt);
    state = result.nextState;
    assert.doesNotThrow(() => assertProjectState(state), prompt);
  }

  assert.equal(state.rooms[1]?.name, 'Room 501');
  assert.equal(state.teachers[1]?.initial, 'DR');
  assert.equal(state.batches[1]?.name, 'L5T1');
});

test('a rejected provider key falls back to the local parser instead of dead-ending', async () => {
  const resolver = createChatActionResolver({
    groqApiKey: 'gsk-rejected-key',
    fetchImpl: async () =>
      new Response(JSON.stringify({ error: { message: 'Invalid API Key' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
  });

  const action = await resolver.resolve('Add a room called QA Local Room with capacity 12', UNIVERSITY_SAMPLE_PROJECT);
  assert.equal(action.type, 'addRoom');
  assert.equal(action.handledLocally, true);
  assert.equal(action.type === 'addRoom' ? action.roomName : '', 'QA Local Room');
});
