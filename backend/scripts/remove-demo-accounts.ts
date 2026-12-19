// Removes the built-in demo accounts (*.demo@example.com, password published in the source) from a database.
// They must never exist on a live site: anyone who reads the code could sign in as an admin or staff member.
//   npm run remove-demo-accounts            (dry run: only lists what it would remove)
//   npm run remove-demo-accounts -- --apply (removes them)
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { buildServices } from "../src/container.js";

const DEMO_IDS = new Set(["user-ananya", "user-vikram", "staff-mehra", "staff-iyer", "admin-demo", "user-multi"]);
const apply = process.argv.includes("--apply");
await connectDatabase();
const { users } = buildServices({ seedDemoData: false });
await users.init?.();
const found = (await users.list()).filter((user) => DEMO_IDS.has(user.id) && /\.demo@example\.com$/i.test(user.email ?? ""));
for (const user of found) {
  process.stdout.write(`${apply ? "Removing" : "Would remove"} ${user.id} (${user.name}, roles: ${(user.roles ?? [user.role]).join("+")})\n`);
  if (apply) await users.remove(user.id);
}
process.stdout.write(found.length ? (apply ? `Removed ${found.length} demo account(s).\n` : "Dry run only. Re-run with --apply to remove them.\n") : "No demo accounts found.\n");
await disconnectDatabase();
