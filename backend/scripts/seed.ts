// Usage:
//   npm run seed --prefix backend                      → demo cases + demo accounts (needs SEED_DEMO_DATA=true semantics; fictional data only)
//   STAFF_NAME="A Analyst" STAFF_EMAIL=analyst@example.org STAFF_PASSWORD='twelve+chars!' npm run seed --prefix backend -- --staff
//   ADMIN_NAME="Blog Admin" ADMIN_EMAIL=editor@example.org ADMIN_PASSWORD='twelve+chars!' npm run seed --prefix backend -- --admin   (blog administrator)
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { buildServices } from "../src/container.js";

const args = new Set(process.argv.slice(2));
// Without a flag this resets the database to demo data, so never do that when an account was evidently intended.
if ([...args].some((arg) => arg !== "--staff" && arg !== "--admin")) throw new Error("Use --staff, --admin or no flag (demo data)");
if (!args.size && (process.env.STAFF_EMAIL || process.env.ADMIN_EMAIL)) throw new Error("Add --staff or --admin. Nothing was changed.");
await connectDatabase();
if (args.has("--staff")) {
  const { auth, runner, users } = buildServices({ seedDemoData: false });
  await runner.ensureInitialised();
  await users.init?.();
  const { STAFF_NAME, STAFF_EMAIL, STAFF_PASSWORD } = process.env;
  if (!STAFF_NAME || !STAFF_EMAIL || !STAFF_PASSWORD) throw new Error("Set STAFF_NAME, STAFF_EMAIL and STAFF_PASSWORD");
  const user = await auth.createStaff({ name: STAFF_NAME, email: STAFF_EMAIL, password: STAFF_PASSWORD });
  process.stdout.write(`Created staff account ${user.name} (${user.id})\n`);
} else if (args.has("--admin")) {
  const { auth, users } = buildServices({ seedDemoData: false });
  await users.init?.();
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error("Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD");
  const user = await auth.createAdmin({ name: ADMIN_NAME, email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  process.stdout.write(`Created blog admin account ${user.name} (${user.id})\n`);
} else {
  const services = buildServices({ seedDemoData: true });
  await services.runner.resetToSeed();
  await services.users.init?.();
  await services.auth.ensureDemoUsers();
  process.stdout.write("Seeded demo cases and demo accounts (password Demo@12345). Do NOT use with real patient data.\n");
}
await disconnectDatabase();
