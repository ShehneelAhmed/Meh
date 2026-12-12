import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { assertDatabaseEnv } from "../src/lib/env";

const execFileAsync = promisify(execFile);

async function backupDatabase() {
  const dbCfg = assertDatabaseEnv();
  const backupDir = path.join(process.cwd(), "database", "backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = path.join(backupDir, `${dbCfg.database}_${stamp}.sql`);

  const mysqldumpCandidates = [
    "mysqldump",
    "C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqldump.exe",
  ];

  let binary = "mysqldump";
  for (const cand of mysqldumpCandidates) {
    if (cand.includes("\\") && fs.existsSync(cand)) {
      binary = cand;
      break;
    }
  }

  const args = [
    `--host=${dbCfg.host}`,
    `--port=${dbCfg.port}`,
    `--user=${dbCfg.user}`,
    "--single-transaction",
    "--routines",
    "--triggers",
    dbCfg.database,
  ];
  if (dbCfg.password) {
    args.unshift(`--password=${dbCfg.password}`);
  }

  const { stdout } = await execFileAsync(binary, args, { maxBuffer: 64 * 1024 * 1024 });
  fs.writeFileSync(outPath, stdout, "utf8");
  console.log(`Database backup created at: ${outPath}`);
}

backupDatabase().catch((err) => {
  console.error("Backup failed:", err);
  process.exit(1);
});
