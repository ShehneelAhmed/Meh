
import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

import { assertDatabaseEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

export async function runMigrations(
  dbNameOverride?: string
): Promise<string[]> {
  const dbCfg = assertDatabaseEnv();
  const dbName = dbNameOverride ?? dbCfg.database;

  if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error("Invalid database name.");
  }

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

  if (
    dbCfg.host.includes("tidbcloud.com") &&
    !sslConfig
  ) {
    throw new Error(
      "TiDB Cloud requires a configured CA certificate. Set DB_SSL_CA_PATH."
    );
  }

  const conn = await mysql.createConnection({
    host: dbCfg.host,
    port: dbCfg.port,
    user: dbCfg.user,
    password: dbCfg.password,
    database: dbName,

    multipleStatements: true,
    timezone: "Z",

    ...(sslConfig ? { ssl: sslConfig } : {}),
  });

  try {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        filename VARCHAR(255) NOT NULL UNIQUE,
        applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const [appliedRows] =
      await conn.query<mysql.RowDataPacket[]>(
        "SELECT filename FROM schema_migrations"
      );

    const applied = new Set(
      appliedRows.map((row) => String(row.filename))
    );

    const migrationsDir = path.join(
      process.cwd(),
      "database",
      "migrations"
    );

    if (!fs.existsSync(migrationsDir)) {
      throw new Error(
        `Migrations directory not found: ${migrationsDir}`
      );
    }

    const files = fs
      .readdirSync(migrationsDir)
      .filter((file) => file.endsWith(".sql"))
      .sort();

    const newlyApplied: string[] = [];

    for (const file of files) {
      if (applied.has(file)) continue;

      const sql = fs.readFileSync(
        path.join(migrationsDir, file),
        "utf8"
      );

      await conn.query(sql);

      await conn.execute(
        "INSERT INTO schema_migrations (filename) VALUES (?)",
        [file]
      );

      newlyApplied.push(file);

      logger.info("Applied database migration", {
        file,
        dbName,
      });
    }

    return newlyApplied;
  } finally {
    await conn.end();
  }
}
