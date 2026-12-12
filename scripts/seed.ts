import { seedDatabase } from "../src/db/seed";
import { closePool } from "../src/db/pool";

async function main() {
  await seedDatabase();
  await closePool();
  console.log("Seed completed.");
}

main().catch(async (err) => {
  console.error("Seed failed:", err);
  await closePool();
  process.exit(1);
});
