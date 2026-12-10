import 'dotenv/config';
import { RowDataPacket } from 'mysql2/promise';
import { createDatabasePool, runMigrations } from '../src/db/mysql';
import { createProjectService } from '../src/db/projectService';
import { ProjectState } from '../src/types';

const TABLES = [
  'app_settings',
  'days',
  'time_slots',
  'rooms',
  'batches',
  'teachers',
  'teacher_preferences',
  'courses',
  'routine',
  'unscheduled',
] as const;

const fixture: ProjectState = {
  title: 'MySQL Integration Test',
  days: ['Saturday', 'Sunday'],
  slots: [
    { id: 'test-slot-1', label: '08:00 - 09:00', group: 'morning', isBreak: false },
    { id: 'test-slot-2', label: '09:00 - 10:00', group: 'morning', isBreak: false },
  ],
  rooms: [{ id: 'test-room', name: 'Test Room', type: 'Theory', capacity: 30 }],
  batches: [{ id: 'test-batch', name: 'Test Batch', studentCount: 20 }],
  teachers: [{
    id: 'test-teacher',
    name: 'Test Teacher',
    initial: 'TT',
    priority: 1,
    prefs: [{ day: 'Saturday', slotIndex: 1 }],
  }],
  courses: [{
    id: 'test-course',
    code: 'TEST 1001',
    title: 'Database Integration',
    teacherId: 'test-teacher',
    roomId: 'test-room',
    batchId: 'test-batch',
    type: 'theory',
    sessionsPerWeek: 1,
    durationSlots: 1,
  }],
  routine: [{
    id: 'test-routine',
    courseId: 'test-course',
    day: 'Saturday',
    startSlotIndex: 1,
    durationSlots: 1,
    isManualOverride: true,
  }],
  unscheduled: [{
    course: {
      id: 'test-course',
      code: 'TEST 1001',
      title: 'Database Integration',
      teacherId: 'test-teacher',
      roomId: 'test-room',
      batchId: 'test-batch',
      type: 'theory',
      sessionsPerWeek: 1,
      durationSlots: 1,
    },
    sessionIndex: 1,
    reason: 'Integration test fixture',
  }],
};

async function main() {
  const testDatabase = process.env.MYSQL_TEST_DATABASE;
  if (!testDatabase || !/_test$/i.test(testDatabase)) {
    throw new Error('Set MYSQL_TEST_DATABASE to a separate database name ending in _test.');
  }
  if (testDatabase === process.env.MYSQL_DATABASE) {
    throw new Error('MYSQL_TEST_DATABASE must not be the application database.');
  }

  const pool = createDatabasePool(testDatabase);
  const service = createProjectService(pool);
  let hasTestData = false;
  try {
    await runMigrations(pool);
    const connection = await pool.getConnection();
    try {
      for (const table of TABLES) {
        const [rows] = await connection.query<RowDataPacket[]>(
          `SELECT COUNT(*) AS row_count FROM \`${table}\``,
        );
        if (Number(rows[0]?.row_count) !== 0) {
          throw new Error(
            `Integration test database table ${table} is not empty. Refusing to overwrite test data.`,
          );
        }
      }
    } finally {
      connection.release();
    }

    await service.saveProjectState(fixture);
    hasTestData = true;
    const expected = { ...fixture, title: 'Updated MySQL Integration Test' };
    await service.saveProjectState(expected);
    const loaded = await service.loadProjectState();
    if (JSON.stringify(loaded) !== JSON.stringify(expected)) {
      throw new Error('MySQL CRUD round-trip did not preserve the test project.');
    }
    console.log('MySQL migrations and project save/load round-trip passed.');
  } finally {
    try {
      if (hasTestData) {
        await service.saveProjectState({
          ...fixture,
          title: 'Integration Test Cleanup',
          days: [],
          slots: [],
          rooms: [],
          batches: [],
          teachers: [],
          courses: [],
          routine: [],
          unscheduled: [],
        });
        const connection = await pool.getConnection();
        try {
          await connection.execute('DELETE FROM app_settings');
        } finally {
          connection.release();
        }
      }
    } finally {
      await pool.end();
    }
  }
}

main().catch((error: unknown) => {
  console.error('MySQL integration check failed:', error);
  process.exitCode = 1;
});
