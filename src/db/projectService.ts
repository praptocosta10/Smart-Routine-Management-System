import { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import {
  Batch,
  Course,
  CourseType,
  ProjectState,
  Room,
  RoutineEntry,
  Teacher,
  TeacherPreference,
  TimeSlot,
  UnscheduledCourse,
} from '../types';
import { assertProjectState } from './validateProjectState';

// A project save replaces every row of the project tables. Two clients (two browser windows, or
// Express and Electron) saving at the same time could interleave their DELETEs and INSERTs and the
// second one failed with "Duplicate entry 'monday' for key 'days.name'". A named advisory lock
// serializes saves across connections and processes; transient errors are retried once.
const SAVE_LOCK_NAME = 'smart_routine_maker_project_save';
const TRANSIENT_SAVE_ERROR_CODES = new Set(['ER_DUP_ENTRY', 'ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT']);

function isTransientSaveError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && TRANSIENT_SAVE_ERROR_CODES.has(code);
}

interface SettingRow extends RowDataPacket {
  setting_value: string;
}

interface DayRow extends RowDataPacket {
  id: number;
  name: string;
}

interface TimeSlotRow extends RowDataPacket {
  id: string;
  label: string;
  slot_group: string;
  is_break: number;
}

interface RoomRow extends RowDataPacket {
  id: string;
  name: string;
  type: string;
  capacity: number | null;
}

interface BatchRow extends RowDataPacket {
  id: string;
  name: string;
  department: string | null;
  student_count: number | null;
}

interface TeacherRow extends RowDataPacket {
  id: string;
  name: string;
  initial: string;
  priority: number;
  email: string | null;
  max_classes_per_day: number | null;
  pref_room_id: string | null;
}

interface PreferenceRow extends RowDataPacket {
  teacher_id: string;
  day_name: string;
  slot_index: number;
  preference_order: number;
}

interface CourseRow extends RowDataPacket {
  id: string;
  code: string;
  title: string;
  teacher_id: string;
  room_id: string;
  batch_id: string;
  type: string;
  sessions_per_week: number;
  duration_slots: number;
  color: string | null;
}

interface RoutineRow extends RowDataPacket {
  id: string;
  course_id: string;
  day_name: string;
  start_slot_index: number;
  duration_slots: number;
  is_manual_override: number;
}

interface UnscheduledRow extends RowDataPacket {
  course_id: string;
  session_index: number;
  reason: string;
}

function requiredEnum<T extends string>(value: string, values: readonly T[], name: string): T {
  if (!values.includes(value as T)) {
    throw new Error(`Database contains an unsupported ${name}: ${value}`);
  }
  return value as T;
}

const ROOM_TYPES: readonly Room['type'][] = ['Theory', 'Lab', 'Tutorial', 'Auditorium', 'Other'];
const COURSE_TYPES: readonly CourseType[] = ['theory', 'lab', 'tutorial', 'project', 'other'];
const SLOT_GROUPS: readonly TimeSlot['group'][] = ['morning', 'afternoon'];

export async function loadProjectStateFromConnection(
  connection: PoolConnection,
): Promise<ProjectState> {
  const [settings] = await connection.execute<SettingRow[]>(
    'SELECT setting_value FROM app_settings WHERE setting_key = ?',
    ['title'],
  );
  const [dayRows] = await connection.query<DayRow[]>(
    'SELECT id, name FROM days ORDER BY sort_order ASC, id ASC',
  );
  const [slotRows] = await connection.query<TimeSlotRow[]>(
    'SELECT id, label, slot_group, is_break FROM time_slots ORDER BY sort_order ASC, id ASC',
  );
  const [roomRows] = await connection.query<RoomRow[]>(
    'SELECT id, name, type, capacity FROM rooms ORDER BY name ASC',
  );
  const [batchRows] = await connection.query<BatchRow[]>(
    'SELECT id, name, department, student_count FROM batches ORDER BY name ASC',
  );
  const [teacherRows] = await connection.query<TeacherRow[]>(
    'SELECT id, name, initial, priority, email, max_classes_per_day, pref_room_id FROM teachers ORDER BY priority ASC, name ASC',
  );
  const [preferenceRows] = await connection.query<PreferenceRow[]>(`
    SELECT tp.teacher_id, d.name AS day_name, ts.sort_order AS slot_index, tp.preference_order
    FROM teacher_preferences tp
    JOIN days d ON d.id = tp.day_id
    JOIN time_slots ts ON ts.id = tp.slot_id
    ORDER BY tp.teacher_id ASC, tp.preference_order ASC
  `);
  const [courseRows] = await connection.query<CourseRow[]>(
    `SELECT id, code, title, teacher_id, room_id, batch_id, type,
            sessions_per_week, duration_slots, color
     FROM courses ORDER BY code ASC`,
  );
  const [routineRows] = await connection.query<RoutineRow[]>(`
    SELECT r.id, r.course_id, d.name AS day_name, ts.sort_order AS start_slot_index,
           r.duration_slots, r.is_manual_override
    FROM routine r
    JOIN days d ON d.id = r.day_id
    JOIN time_slots ts ON ts.id = r.start_slot_id
    ORDER BY d.sort_order ASC, ts.sort_order ASC, r.id ASC
  `);
  const [unscheduledRows] = await connection.query<UnscheduledRow[]>(
    'SELECT course_id, session_index, reason FROM unscheduled ORDER BY id ASC',
  );

  const slots: TimeSlot[] = slotRows.map((row) => ({
    id: row.id,
    label: row.label,
    group: requiredEnum(row.slot_group, SLOT_GROUPS, 'time-slot group'),
    isBreak: Boolean(row.is_break),
  }));
  const preferencesByTeacher = new Map<string, TeacherPreference[]>();
  for (const row of preferenceRows) {
    const preferences = preferencesByTeacher.get(row.teacher_id) || [];
    preferences.push({ day: row.day_name, slotIndex: row.slot_index });
    preferencesByTeacher.set(row.teacher_id, preferences);
  }

  const teachers: Teacher[] = teacherRows.map((row) => ({
    id: row.id,
    name: row.name,
    initial: row.initial,
    priority: row.priority,
    email: row.email ?? undefined,
    maxClassesPerDay: row.max_classes_per_day ?? undefined,
    prefRoomId: row.pref_room_id ?? undefined,
    prefs: preferencesByTeacher.get(row.id) || [],
  }));
  const courses: Course[] = courseRows.map((row) => ({
    id: row.id,
    code: row.code,
    title: row.title,
    teacherId: row.teacher_id,
    roomId: row.room_id,
    batchId: row.batch_id,
    type: requiredEnum(row.type, COURSE_TYPES, 'course type'),
    sessionsPerWeek: row.sessions_per_week,
    durationSlots: row.duration_slots,
    color: row.color ?? undefined,
  }));
  const courseById = new Map(courses.map((course) => [course.id, course]));

  return {
    title: settings[0] ? settings[0].setting_value : 'Academic Class Routine Timetable',
    days: dayRows.map((row) => row.name),
    slots,
    rooms: roomRows.map((row) => ({
      id: row.id,
      name: row.name,
      type: requiredEnum(row.type, ROOM_TYPES, 'room type'),
      capacity: row.capacity ?? undefined,
    })),
    batches: batchRows.map((row) => ({
      id: row.id,
      name: row.name,
      department: row.department ?? undefined,
      studentCount: row.student_count ?? undefined,
    })),
    teachers,
    courses,
    routine: routineRows.map((row) => {
      if (row.start_slot_index < 0 || row.start_slot_index >= slots.length) {
        throw new Error(`Routine entry ${row.id} refers to an unknown starting slot.`);
      }
      return {
        id: row.id,
        courseId: row.course_id,
        day: row.day_name,
        startSlotIndex: row.start_slot_index,
        durationSlots: row.duration_slots,
        isManualOverride: Boolean(row.is_manual_override),
      };
    }),
    unscheduled: unscheduledRows.map((row): UnscheduledCourse => {
      const course = courseById.get(row.course_id);
      if (!course) {
        throw new Error(`Unscheduled session refers to missing course ${row.course_id}.`);
      }
      return {
        course,
        sessionIndex: row.session_index,
        reason: row.reason,
      };
    }),
  };
}

export async function replaceProjectStateInConnection(
  connection: PoolConnection,
  input: ProjectState,
): Promise<void> {
  assertProjectState(input);

  await connection.execute('DELETE FROM unscheduled');
  await connection.execute('DELETE FROM routine');
  await connection.execute('DELETE FROM teacher_preferences');
  await connection.execute('DELETE FROM courses');
  await connection.execute('DELETE FROM teachers');
  await connection.execute('DELETE FROM batches');
  await connection.execute('DELETE FROM rooms');
  await connection.execute('DELETE FROM time_slots');
  await connection.execute('DELETE FROM days');
  await connection.execute('DELETE FROM app_settings');

  await connection.execute(
    'INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)',
    ['title', input.title],
  );

  const dayIds = new Map<string, number>();
  for (const [index, day] of input.days.entries()) {
    const [result] = await connection.execute<ResultSetHeader>(
      'INSERT INTO days (name, sort_order) VALUES (?, ?)',
      [day, index],
    );
    dayIds.set(day, result.insertId);
  }

  for (const [index, slot] of input.slots.entries()) {
    await connection.execute(
      `INSERT INTO time_slots (id, label, slot_group, is_break, sort_order)
       VALUES (?, ?, ?, ?, ?)`,
      [slot.id, slot.label, slot.group, slot.isBreak ? 1 : 0, index],
    );
  }

  for (const room of input.rooms) {
    await connection.execute(
      'INSERT INTO rooms (id, name, type, capacity) VALUES (?, ?, ?, ?)',
      [room.id, room.name, room.type, room.capacity ?? null],
    );
  }

  for (const batch of input.batches) {
    await connection.execute(
      'INSERT INTO batches (id, name, department, student_count) VALUES (?, ?, ?, ?)',
      [batch.id, batch.name, batch.department ?? null, batch.studentCount ?? null],
    );
  }

  for (const teacher of input.teachers) {
    await connection.execute(
      `INSERT INTO teachers (id, name, initial, priority, email, max_classes_per_day, pref_room_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        teacher.id,
        teacher.name,
        teacher.initial,
        teacher.priority,
        teacher.email ?? null,
        teacher.maxClassesPerDay ?? null,
        teacher.prefRoomId ?? null,
      ],
    );
  }

  for (const teacher of input.teachers) {
    for (const [preferenceOrder, preference] of teacher.prefs.entries()) {
      const slot = input.slots[preference.slotIndex];
      const dayId = dayIds.get(preference.day);
      if (!dayId || !slot) {
        throw new Error(`Teacher ${teacher.id} has a preference for an unknown day or slot.`);
      }
      await connection.execute(
        `INSERT INTO teacher_preferences
           (teacher_id, preference_order, day_id, slot_id)
         VALUES (?, ?, ?, ?)`,
        [teacher.id, preferenceOrder, dayId, slot.id],
      );
    }
  }

  for (const course of input.courses) {
    await connection.execute(
      `INSERT INTO courses
         (id, code, title, teacher_id, room_id, batch_id, type,
          sessions_per_week, duration_slots, color)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        course.id,
        course.code,
        course.title,
        course.teacherId,
        course.roomId,
        course.batchId,
        course.type,
        course.sessionsPerWeek,
        course.durationSlots,
        course.color ?? null,
      ],
    );
  }

  for (const entry of input.routine) {
    const slot = input.slots[entry.startSlotIndex];
    const dayId = dayIds.get(entry.day);
    if (!slot || !dayId) {
      throw new Error(`Routine entry ${entry.id} has an unknown day or starting slot.`);
    }
    await connection.execute(
      `INSERT INTO routine
         (id, course_id, day_id, start_slot_id, duration_slots, is_manual_override)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        entry.id,
        entry.courseId,
        dayId,
        slot.id,
        entry.durationSlots,
        entry.isManualOverride ? 1 : 0,
      ],
    );
  }

  for (const item of input.unscheduled) {
    await connection.execute(
      'INSERT INTO unscheduled (course_id, session_index, reason) VALUES (?, ?, ?)',
      [item.course.id, item.sessionIndex, item.reason],
    );
  }
}

export function createProjectService(pool: Pool) {
  return {
    async loadProjectState(): Promise<ProjectState> {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const state = await loadProjectStateFromConnection(connection);
        await connection.commit();
        return state;
      } catch (error) {
        try {
          await connection.rollback();
        } catch (rollbackError) {
          throw new AggregateError(
            [error, rollbackError],
            'Loading the project failed and the read transaction could not be rolled back.',
          );
        }
        throw error;
      } finally {
        connection.release();
      }
    },

    async saveProjectState(state: ProjectState): Promise<void> {
      assertProjectState(state);
      const connection = await pool.getConnection();
      let holdsLock = false;
      try {
        const [lockRows] = await connection.query<RowDataPacket[]>(
          'SELECT GET_LOCK(?, 15) AS acquired',
          [SAVE_LOCK_NAME],
        );
        holdsLock = Number(lockRows[0]?.acquired) === 1;
        if (!holdsLock) {
          throw new Error('Another save is still in progress. Please retry in a moment.');
        }

        let lastError: unknown = null;
        for (let attempt = 1; attempt <= 2; attempt += 1) {
          try {
            await connection.beginTransaction();
            await replaceProjectStateInConnection(connection, state);
            await connection.commit();
            return;
          } catch (error) {
            lastError = error;
            try {
              await connection.rollback();
            } catch {
              // The connection is unusable after a failed rollback; the lock is released in `finally`.
            }
            if (!isTransientSaveError(error) || attempt === 2) throw error;
          }
        }
        throw lastError ?? new Error('Saving the project failed.');
      } finally {
        if (holdsLock) {
          try {
            await connection.query('SELECT RELEASE_LOCK(?)', [SAVE_LOCK_NAME]);
          } catch {
            // Best effort: MySQL also drops a named lock when its connection closes.
          }
        }
        connection.release();
      }
    },
  };
}
