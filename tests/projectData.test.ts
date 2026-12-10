import assert from 'node:assert/strict';
import { test } from 'node:test';
import initSqlJs from 'sql.js';
import { readLegacySqliteProject } from '../src/db/legacySqlite';
import { assertProjectState } from '../src/db/validateProjectState';
import { HIGHSCHOOL_SAMPLE_PROJECT, UNIVERSITY_SAMPLE_PROJECT } from '../src/data/sampleData';

test('existing demonstration projects satisfy the MySQL data constraints', () => {
  assertProjectState(UNIVERSITY_SAMPLE_PROJECT);
  assertProjectState(HIGHSCHOOL_SAMPLE_PROJECT);
});

async function createLegacyFixture(unscheduledCourseId = 'course-1'): Promise<Uint8Array> {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  db.exec(`
    CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE days (id INTEGER PRIMARY KEY, name TEXT NOT NULL, sort_order INTEGER NOT NULL);
    CREATE TABLE time_slots (id TEXT PRIMARY KEY, label TEXT NOT NULL, slot_group TEXT NOT NULL, is_break INTEGER, sort_order INTEGER NOT NULL);
    CREATE TABLE rooms (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, capacity INTEGER);
    CREATE TABLE batches (id TEXT PRIMARY KEY, name TEXT NOT NULL, department TEXT, student_count INTEGER);
    CREATE TABLE teachers (id TEXT PRIMARY KEY, name TEXT NOT NULL, initial TEXT NOT NULL, priority INTEGER NOT NULL, email TEXT, max_classes_per_day INTEGER, prefs TEXT);
    CREATE TABLE courses (id TEXT PRIMARY KEY, code TEXT NOT NULL, title TEXT NOT NULL, teacher_id TEXT NOT NULL, room_id TEXT NOT NULL, batch_id TEXT NOT NULL, type TEXT NOT NULL, sessions_per_week INTEGER NOT NULL, duration_slots INTEGER NOT NULL, color TEXT);
    CREATE TABLE routine (id TEXT PRIMARY KEY, course_id TEXT NOT NULL, day TEXT NOT NULL, start_slot_index INTEGER NOT NULL, duration_slots INTEGER NOT NULL, is_manual_override INTEGER);
    CREATE TABLE unscheduled (id INTEGER PRIMARY KEY, course_id TEXT NOT NULL, session_index INTEGER NOT NULL, reason TEXT NOT NULL);

    INSERT INTO app_settings VALUES ('title', 'Legacy Test Project');
    INSERT INTO days VALUES (1, 'Saturday', 0);
    INSERT INTO time_slots VALUES ('slot-1', '08:20 - 09:50', 'morning', 0, 0);
    INSERT INTO rooms VALUES ('room-1', 'Room 1', 'Theory', 30);
    INSERT INTO batches VALUES ('batch-1', 'L1T1', 'ICE', 25);
    INSERT INTO teachers VALUES ('teacher-1', 'Test Teacher', 'TT', 1, NULL, 3, '[{"day":"Saturday","slotIndex":0}]');
    INSERT INTO courses VALUES ('course-1', 'ICE 1001', 'Foundations', 'teacher-1', 'room-1', 'batch-1', 'theory', 2, 1, NULL);
    INSERT INTO routine VALUES ('routine-1', 'course-1', 'Saturday', 0, 1, 1);
  `);
  db.run('INSERT INTO unscheduled VALUES (1, ?, 1, ?)', [unscheduledCourseId, 'Test unscheduled record']);
  const bytes = db.export();
  db.close();
  return bytes;
}

test('reads and validates a complete legacy SQLite project', async () => {
  const project = await readLegacySqliteProject(await createLegacyFixture());
  assertProjectState(project);
  assert.equal(project.title, 'Legacy Test Project');
  assert.equal(project.rooms.length, 1);
  assert.equal(project.teachers[0].prefs[0].slotIndex, 0);
  assert.equal(project.routine[0].isManualOverride, true);
  assert.equal(project.unscheduled[0].course.id, 'course-1');
});

test('rejects legacy unscheduled rows referring to missing courses', async () => {
  await assert.rejects(
    readLegacySqliteProject(await createLegacyFixture('missing-course')),
    /missing course missing-course/,
  );
});

test('rejects a project with an invalid relational reference before saving', async () => {
  const project = await readLegacySqliteProject(await createLegacyFixture());
  project.courses[0].roomId = 'missing-room';
  assert.throws(() => assertProjectState(project), /unknown room missing-room/);
});
