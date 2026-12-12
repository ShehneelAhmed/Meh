
import mysql, {
  Pool,
  PoolConnection,
  ResultSetHeader,
  RowDataPacket,
} from "mysql2/promise";

import fs from "node:fs";
import path from "node:path";

import { assertDatabaseEnv } from "@/lib/env";

declare global {
  var __mehMysqlPool: Pool | undefined;
}

export function getPool(): Pool {
  if (!globalThis.__mehMysqlPool) {
    const dbCfg = assertDatabaseEnv();

    const caPath = process.env.DB_SSL_CA_PATH?.trim();

    let sslConfig: { ca: string; rejectUnauthorized: boolean } | undefined;

    if (caPath) {
      const resolvedCaPath = path.isAbsolute(caPath)
        ? caPath
        : path.resolve(process.cwd(), caPath);

      if (!fs.existsSync(resolvedCaPath)) {
        throw new Error(
          `Database CA certificate not found: ${resolvedCaPath}`
        );
      }

      sslConfig = {
        ca: fs.readFileSync(resolvedCaPath, "utf8"),
        rejectUnauthorized: true,
      };
    }

    globalThis.__mehMysqlPool = mysql.createPool({
      host: dbCfg.host,
      port: dbCfg.port,
      user: dbCfg.user,
      password: dbCfg.password,
      database: dbCfg.database,

      waitForConnections: true,
      connectionLimit: dbCfg.connectionLimit,
      queueLimit: 0,

      namedPlaceholders: false,
      decimalNumbers: true,
      timezone: "Z",

      ...(sslConfig ? { ssl: sslConfig } : {}),
    });
  }

  return globalThis.__mehMysqlPool;
}

export type DbExecutor = Pool | PoolConnection;

export async function queryRows<T = RowDataPacket>(
  sql: string,
  params: unknown[] = [],
  executor: DbExecutor = getPool()
): Promise<T[]> {
  const [rows] = await executor.query<RowDataPacket[]>(
    sql,
    params
  );

  return rows as unknown as T[];
}

export async function queryOne<T = RowDataPacket>(
  sql: string,
  params: unknown[] = [],
  executor: DbExecutor = getPool()
): Promise<T | null> {
  const rows = await queryRows<T>(sql, params, executor);

  return rows[0] ?? null;
}

export async function executeSql(
  sql: string,
  params: unknown[] = [],
  executor: DbExecutor = getPool()
): Promise<ResultSetHeader> {
  const [result] = await executor.execute<ResultSetHeader>(
    sql,
    params as any
  );

  return result;
}

export async function withTransaction<T>(
  fn: (conn: PoolConnection) => Promise<T>
): Promise<T> {
  const conn = await getPool().getConnection();

  try {
    await conn.beginTransaction();

    const result = await fn(conn);

    await conn.commit();

    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // Ignore rollback error if connection dropped
    }

    throw err;
  } finally {
    conn.release();
  }
}

export async function closePool(): Promise<void> {
  if (globalThis.__mehMysqlPool) {
    await globalThis.__mehMysqlPool.end();

    globalThis.__mehMysqlPool = undefined;
  }
}
