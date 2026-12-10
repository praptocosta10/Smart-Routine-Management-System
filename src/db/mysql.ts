import fs from 'node:fs/promises';
import path from 'node:path';
import mysql, { Pool, PoolOptions, RowDataPacket } from 'mysql2/promise';

const MIGRATION_LOCK = 'smart_routine_migrations';

function getIntegerEnvironmentValue(name: string, fallback: number): number {
  const value = process.env[name];
  if (!value) return fallback;

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`${name} must be an integer between 1 and 65535.`);
  }
  return parsed;
}

export function createDatabasePool(databaseName = process.env.MYSQL_DATABASE): Pool {
  const host = process.env.MYSQL_HOST || '127.0.0.1';
  const user = process.env.MYSQL_USER;
  const database = databaseName;

  if (!user || !database) {
    throw new Error('MYSQL_USER and MYSQL_DATABASE must be configured in the backend environment.');
  }

  const options: PoolOptions = {
    host,
    port: getIntegerEnvironmentValue('MYSQL_PORT', 3306),
    user,
    password: process.env.MYSQL_PASSWORD || '',
    database,
    allowPublicKeyRetrieval: ['127.0.0.1', 'localhost', '::1'].includes(host),
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: 'utf8mb4',
    multipleStatements: false,
  };

  return mysql.createPool(options);
}

export async function runMigrations(
  pool: Pool,
  migrationsDirectory = path.resolve(process.cwd(), 'database', 'migrations'),
): Promise<void> {
  const connection = await pool.getConnection();
  let lockAcquired = false;

  try {
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        migration_id VARCHAR(191) NOT NULL PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
    `);

    const [lockRows] = await connection.query<RowDataPacket[]>(
      'SELECT GET_LOCK(?, 30) AS acquired',
      [MIGRATION_LOCK],
    );
    lockAcquired = Number(lockRows[0]?.acquired) === 1;
    if (!lockAcquired) {
      throw new Error('Timed out waiting for the database migration lock.');
    }

    const files = (await fs.readdir(migrationsDirectory))
      .filter((name) => /^\d+_.+\.sql$/i.test(name))
      .sort();
    if (files.length === 0) {
      throw new Error(`No SQL migrations were found in ${migrationsDirectory}.`);
    }

    for (const migrationId of files) {
      const [existing] = await connection.execute<RowDataPacket[]>(
        'SELECT migration_id FROM schema_migrations WHERE migration_id = ?',
        [migrationId],
      );
      if (existing.length > 0) continue;

      const migrationSql = await fs.readFile(path.join(migrationsDirectory, migrationId), 'utf8');
      const statements = migrationSql
        .split(';')
        .map((statement) => statement.trim())
        .filter((statement) => statement.length > 0);

      for (const statement of statements) {
        await connection.query(statement);
      }

      await connection.execute(
        'INSERT INTO schema_migrations (migration_id) VALUES (?)',
        [migrationId],
      );
      console.info(`Applied database migration ${migrationId}`);
    }
  } finally {
    try {
      if (lockAcquired) {
        await connection.query('SELECT RELEASE_LOCK(?)', [MIGRATION_LOCK]);
      }
    } finally {
      connection.release();
    }
  }
}
