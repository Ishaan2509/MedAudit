// Usage:
//   npm run seed --prefix backend                      → demo cases + demo accounts (needs SEED_DEMO_DATA=true semantics; fictional data only)
//   STAFF_NAME="A Analyst" STAFF_EMAIL=analyst@example.org STAFF_PASSWORD='twelve+chars!' npm run seed --prefix backend -- --staff
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { buildServices } from "../src/container.js";

const args = new Set(process.argv.slice(2));
await connectDatabase();
if (args.has("--staff")) {
  const { auth, runner, users } = buildServices({ seedDemoData: false });
  await runner.ensureInitialised();
  await users.init?.();
  const { STAFF_NAME, STAFF_EMAIL, STAFF_PASSWORD } = process.env;
  if (!STAFF_NAME || !STAFF_EMAIL || !STAFF_PASSWORD) throw new Error("Set STAFF_NAME, STAFF_EMAIL and STAFF_PASSWORD");
  const user = await auth.createStaff({ name: STAFF_NAME, email: STAFF_EMAIL, password: STAFF_PASSWORD });
  process.stdout.write(`Created staff account ${user.name} (${user.id})\n`);
} else {
  const services = buildServices({ seedDemoData: true });
  await services.runner.resetToSeed();
  await services.users.init?.();
  await services.auth.ensureDemoUsers();
  process.stdout.write("Seeded demo cases and demo accounts (password Demo@12345). Do NOT use with real patient data.\n");
}
await disconnectDatabase();
