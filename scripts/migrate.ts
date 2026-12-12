import { runMigrations } from "../src/db/migrate";

async function main() {
  const applied = await runMigrations();
  if (applied.length === 0) {
    console.log("All migrations are already up to date.");
  } else {
    console.log("Applied migrations:", applied.join(", "));
  }
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
