import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { RowDataPacket } from 'mysql2/promise';
import { createDatabasePool, runMigrations } from '../src/db/mysql';

const DATA_TABLES = [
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

async function main() {
  const pool = createDatabasePool();
  try {
    await runMigrations(pool);
    const connection = await pool.getConnection();
    try {
      for (const table of DATA_TABLES) {
        const [rows] = await connection.query<RowDataPacket[]>(
          `SELECT COUNT(*) AS row_count FROM \`${table}\``,
        );
        if (Number(rows[0]?.row_count) > 0) {
          throw new Error(
            `Table ${table} already contains data. Demo seed refused to overwrite it.`,
          );
        }
      }

      const seedPath = path.resolve(process.cwd(), 'database', 'seed.sql');
      const statements = (await readFile(seedPath, 'utf8'))
        .split(';')
        .map((statement) => statement.trim())
        .filter((statement) => statement.length > 0);

      await connection.beginTransaction();
      try {
        for (const statement of statements) {
          await connection.query(statement);
        }
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      }
      console.log('Demo data was inserted into the empty MySQL database.');
    } finally {
      connection.release();
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('Demo seed failed:', error);
  process.exitCode = 1;
});
