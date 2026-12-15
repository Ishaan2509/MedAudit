// Usage:
//   npm run seed --prefix backend                      → demo cases + demo accounts (needs SEED_DEMO_DATA=true semantics; fictional data only)
//   STAFF_NAME="A Analyst" STAFF_EMAIL=analyst@example.org STAFF_PASSWORD='twelve+chars!' npm run seed --prefix backend -- --staff
//   ADMIN_NAME="Blog Admin" ADMIN_EMAIL=editor@example.org ADMIN_PASSWORD='twelve+chars!' npm run seed --prefix backend -- --admin   (blog administrator)
// One email can hold several roles, and the person switches between them without signing out:
//   --staff / --admin with an email that already has an account ADD that role to it (the password is kept unless one is given).
//   PATIENT_EMAIL=person@example.org npm run seed --prefix backend -- --patient        (add the patient role to an existing account)
//   REVOKE_EMAIL=person@example.org REVOKE_ROLE=staff npm run seed --prefix backend -- --revoke   (take one role away)
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { buildServices } from "../src/container.js";

const args = new Set(process.argv.slice(2));
// Without a flag this resets the database to demo data, so never do that when an account was evidently intended.
if ([...args].some((arg) => !["--staff", "--admin", "--patient", "--revoke"].includes(arg)) || args.size > 1) throw new Error("Use one of --staff, --admin, --patient, --revoke, or no flag (demo data)");
if (!args.size && (process.env.STAFF_EMAIL || process.env.ADMIN_EMAIL || process.env.PATIENT_EMAIL || process.env.REVOKE_EMAIL)) throw new Error("Add --staff, --admin, --patient or --revoke. Nothing was changed.");
await connectDatabase();
if (args.has("--staff")) {
  const { auth, runner, users } = buildServices({ seedDemoData: false });
  await runner.ensureInitialised();
  await users.init?.();
  const { STAFF_NAME, STAFF_EMAIL, STAFF_PASSWORD } = process.env;
  if (!STAFF_EMAIL) throw new Error("Set STAFF_EMAIL (and STAFF_NAME and STAFF_PASSWORD for a new account)");
  const user = await auth.createStaff({ name: STAFF_NAME, email: STAFF_EMAIL, password: STAFF_PASSWORD });
  process.stdout.write(`${user.roles?.length && user.roles.length > 1 ? "Added the staff role to" : "Created staff account"} ${user.name} (${user.id}); roles: ${user.roles?.join(", ")}\n`);
} else if (args.has("--admin")) {
  const { auth, users } = buildServices({ seedDemoData: false });
  await users.init?.();
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL) throw new Error("Set ADMIN_EMAIL (and ADMIN_NAME and ADMIN_PASSWORD for a new account)");
  const user = await auth.createAdmin({ name: ADMIN_NAME, email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
  process.stdout.write(`${user.roles?.length && user.roles.length > 1 ? "Added the blog admin role to" : "Created blog admin account"} ${user.name} (${user.id}); roles: ${user.roles?.join(", ")}\n`);
} else if (args.has("--patient")) {
  const { auth, users } = buildServices({ seedDemoData: false });
  await users.init?.();
  if (!process.env.PATIENT_EMAIL) throw new Error("Set PATIENT_EMAIL");
  const user = await auth.grantPatientRole(process.env.PATIENT_EMAIL);
  process.stdout.write(`Added the patient role to ${user.name} (${user.id}); roles: ${user.roles?.join(", ")}\n`);
} else if (args.has("--revoke")) {
  const { auth, users } = buildServices({ seedDemoData: false });
  await users.init?.();
  const { REVOKE_EMAIL, REVOKE_ROLE } = process.env;
  if (!REVOKE_EMAIL || !["patient", "staff", "admin"].includes(REVOKE_ROLE ?? "")) throw new Error("Set REVOKE_EMAIL and REVOKE_ROLE (patient, staff or admin)");
  const user = await auth.revokeRole(REVOKE_EMAIL, REVOKE_ROLE as "patient" | "staff" | "admin");
  process.stdout.write(`Removed the ${REVOKE_ROLE} role from ${user.name} (${user.id}); roles now: ${user.roles?.join(", ")}\n`);
} else {
  const services = buildServices({ seedDemoData: true });
  await services.runner.resetToSeed();
  await services.users.init?.();
  await services.auth.ensureDemoUsers();
  process.stdout.write("Seeded demo cases and demo accounts (password Demo@12345). Do NOT use with real patient data.\n");
}
await disconnectDatabase();
