import initSqlJs, { Database, SqlValue } from 'sql.js';
import {
  Batch,
  Course,
  CourseType,
  ProjectState,
  Room,
  RoutineEntry,
  Teacher,
  TimeSlot,
  UnscheduledCourse,
} from '../types';

type SqlRow = Record<string, SqlValue>;

function rows(db: Database, sql: string): SqlRow[] {
  const result = db.exec(sql)[0];
  if (!result) return [];
  return result.values.map((values) =>
    Object.fromEntries(result.columns.map((column, index) => [column, values[index]])),
  );
}

function stringValue(value: SqlValue | undefined, field: string): string {
  if (typeof value !== 'string') throw new Error(`SQLite field ${field} is not text.`);
  return value;
}

function numberValue(value: SqlValue | undefined, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`SQLite field ${field} is not a finite number.`);
  }
  return value;
}

function optionalString(value: SqlValue | undefined): string | undefined {
  return value === null || value === undefined ? undefined : stringValue(value, 'optional value');
}

function optionalNumber(value: SqlValue | undefined): number | undefined {
  return value === null || value === undefined ? undefined : numberValue(value, 'optional value');
}

export async function readLegacySqliteProject(fileBytes: Uint8Array): Promise<ProjectState> {
  const SQL = await initSqlJs();
  const db = new SQL.Database(fileBytes);

  try {
    const settings = rows(db, "SELECT value FROM app_settings WHERE key = 'title'");
    const days: string[] = rows(db, 'SELECT name FROM days ORDER BY sort_order ASC')
      .map((row) => stringValue(row.name, 'days.name'));
    const slots: TimeSlot[] = rows(
      db,
      'SELECT id, label, slot_group, is_break FROM time_slots ORDER BY sort_order ASC',
    ).map((row) => ({
      id: stringValue(row.id, 'time_slots.id'),
      label: stringValue(row.label, 'time_slots.label'),
      group: stringValue(row.slot_group, 'time_slots.slot_group') as TimeSlot['group'],
      isBreak: Boolean(row.is_break),
    }));
    const rooms: Room[] = rows(
      db,
      'SELECT id, name, type, capacity FROM rooms ORDER BY name ASC',
    ).map((row) => ({
      id: stringValue(row.id, 'rooms.id'),
      name: stringValue(row.name, 'rooms.name'),
      type: stringValue(row.type, 'rooms.type') as Room['type'],
      capacity: optionalNumber(row.capacity),
    }));
    const batches: Batch[] = rows(
      db,
      'SELECT id, name, department, student_count FROM batches ORDER BY name ASC',
    ).map((row) => ({
      id: stringValue(row.id, 'batches.id'),
      name: stringValue(row.name, 'batches.name'),
      department: optionalString(row.department),
      studentCount: optionalNumber(row.student_count),
    }));
    const teachers: Teacher[] = rows(
      db,
      `SELECT id, name, initial, priority, email, max_classes_per_day, prefs
       FROM teachers ORDER BY priority ASC, name ASC`,
    ).map((row) => {
      const prefsText = optionalString(row.prefs);
      let prefs: Teacher['prefs'] = [];
      if (prefsText) {
        const parsed: unknown = JSON.parse(prefsText);
        if (!Array.isArray(parsed)) {
          throw new Error(`Teacher ${String(row.id)} has invalid SQLite preferences.`);
        }
        prefs = parsed as Teacher['prefs'];
      }
      return {
        id: stringValue(row.id, 'teachers.id'),
        name: stringValue(row.name, 'teachers.name'),
        initial: stringValue(row.initial, 'teachers.initial'),
        priority: numberValue(row.priority, 'teachers.priority'),
        email: optionalString(row.email),
        maxClassesPerDay: optionalNumber(row.max_classes_per_day),
        prefs,
      };
    });
    const courses: Course[] = rows(
      db,
      `SELECT id, code, title, teacher_id, room_id, batch_id, type,
              sessions_per_week, duration_slots, color
       FROM courses ORDER BY code ASC`,
    ).map((row) => ({
      id: stringValue(row.id, 'courses.id'),
      code: stringValue(row.code, 'courses.code'),
      title: stringValue(row.title, 'courses.title'),
      teacherId: stringValue(row.teacher_id, 'courses.teacher_id'),
      roomId: stringValue(row.room_id, 'courses.room_id'),
      batchId: stringValue(row.batch_id, 'courses.batch_id'),
      type: stringValue(row.type, 'courses.type') as CourseType,
      sessionsPerWeek: numberValue(row.sessions_per_week, 'courses.sessions_per_week'),
      durationSlots: numberValue(row.duration_slots, 'courses.duration_slots'),
      color: optionalString(row.color),
    }));
    const routine: RoutineEntry[] = rows(
      db,
      `SELECT id, course_id, day, start_slot_index, duration_slots, is_manual_override
       FROM routine ORDER BY rowid ASC`,
    ).map((row) => ({
      id: stringValue(row.id, 'routine.id'),
      courseId: stringValue(row.course_id, 'routine.course_id'),
      day: stringValue(row.day, 'routine.day'),
      startSlotIndex: numberValue(row.start_slot_index, 'routine.start_slot_index'),
      durationSlots: numberValue(row.duration_slots, 'routine.duration_slots'),
      isManualOverride: Boolean(row.is_manual_override),
    }));

    const coursesById = new Map(courses.map((course) => [course.id, course]));
    const unscheduled: UnscheduledCourse[] = rows(
      db,
      'SELECT course_id, session_index, reason FROM unscheduled ORDER BY id ASC',
    ).map((row) => {
      const courseId = stringValue(row.course_id, 'unscheduled.course_id');
      const course = coursesById.get(courseId);
      if (!course) {
        throw new Error(`SQLite unscheduled entry refers to missing course ${courseId}.`);
      }
      return {
        course,
        sessionIndex: numberValue(row.session_index, 'unscheduled.session_index'),
        reason: stringValue(row.reason, 'unscheduled.reason'),
      };
    });

    return {
      title: settings[0] ? stringValue(settings[0].value, 'app_settings.value') : 'Academic Class Routine Timetable',
      days,
      slots,
      rooms,
      batches,
      teachers,
      courses,
      routine,
      unscheduled,
    };
  } finally {
    db.close();
  }
}
