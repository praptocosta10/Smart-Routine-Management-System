import 'dotenv/config';
import { copyFile, access, readFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { createDatabasePool, runMigrations } from '../src/db/mysql';
import { loadProjectStateFromConnection, replaceProjectStateInConnection } from '../src/db/projectService';
import { readLegacySqliteProject } from '../src/db/legacySqlite';
import { assertProjectState } from '../src/db/validateProjectState';
import { ProjectState } from '../src/types';

const TABLES_WITH_USER_DATA = [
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

function parseArguments(args: string[]) {
  let inputPath = path.resolve(process.cwd(), 'database.db');
  let apply = false;

  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--input') {
      const value = args[index + 1];
      if (!value) throw new Error('--input requires a SQLite file path.');
      inputPath = path.resolve(value);
      index += 1;
    } else if (args[index] === '--apply') {
      apply = true;
    } else if (args[index] === '--help') {
      console.log('Usage: npm run db:migrate -- [--input <database.db>] [--apply]');
      console.log('Without --apply, this command only validates and reports SQLite data.');
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${args[index]}`);
    }
  }
  return { inputPath, apply };
}

function comparableState(state: ProjectState): string {
  return JSON.stringify({
    ...state,
    routine: [...state.routine].sort((a, b) => a.id.localeCompare(b.id)),
    unscheduled: [...state.unscheduled].sort(
      (a, b) => a.course.id.localeCompare(b.course.id) || a.sessionIndex - b.sessionIndex,
    ),
  });
}

async function assertTargetIsEmpty(connection: PoolConnection): Promise<void> {
  for (const table of TABLES_WITH_USER_DATA) {
    const [rows] = await connection.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS row_count FROM \`${table}\``,
    );
    if (Number(rows[0]?.row_count) !== 0) {
      throw new Error(
        `Migration target table ${table} is not empty. Refusing to overwrite existing MySQL data.`,
      );
    }
  }
}

async function main() {
  const { inputPath, apply } = parseArguments(process.argv.slice(2));
  await access(inputPath);
  const state = await readLegacySqliteProject(await readFile(inputPath));
  assertProjectState(state);

  console.log(`SQLite source: ${inputPath}`);
  console.log(
    `Validated ${state.rooms.length} rooms, ${state.batches.length} batches, ` +
    `${state.teachers.length} teachers, ${state.courses.length} courses, ` +
    `${state.routine.length} routine entries, and ${state.unscheduled.length} unscheduled entries.`,
  );

  if (!apply) {
    console.log('Dry run complete. No database or SQLite files were modified.');
    console.log('Review the counts, then rerun with --apply to import into an empty MySQL database.');
    return;
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = `${inputPath}.pre-mysql-${timestamp}.bak`;
  await copyFile(inputPath, backupPath, constants.COPYFILE_EXCL);
  console.log(`Created SQLite safety copy: ${backupPath}`);

  const pool = createDatabasePool();
  try {
    await runMigrations(pool);
    const connection = await pool.getConnection();
    try {
      await assertTargetIsEmpty(connection);
      await connection.beginTransaction();
      try {
        await replaceProjectStateInConnection(connection, state);
        const imported = await loadProjectStateFromConnection(connection);
        if (comparableState(imported) !== comparableState(state)) {
          throw new Error('Imported MySQL project state does not match the SQLite source.');
        }
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      }
    } finally {
      connection.release();
    }

    console.log('Migration verified before commit. The SQLite source and its safety copy were left untouched.');
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('SQLite migration failed:', error);
  process.exitCode = 1;
});
