// Adds a role to an account that already exists, or removes one. It never creates a second account: the role is added
// to the same user record (its `roles` list), so the person signs in once and switches between roles.
//   npm run add-role -- someone@example.org admin          (website super admin; other admin roles are set in the admin panel)
//   npm run add-role -- someone@example.org staff          (internal staff; add a sub-role as a third word, e.g. analyst)
//   npm run add-role -- someone@example.org patient
//   npm run add-role -- someone@example.org staff --remove  (take the role away again)
// A brand-new account (no existing email) must be made with `npm run seed -- --staff|--admin`, which needs a name and password.
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { buildServices } from "../src/container.js";

const [email, role, ...rest] = process.argv.slice(2);
const remove = rest.includes("--remove");
const staffRole = rest.find((word) => !word.startsWith("--"));
if (!email || !["patient", "staff", "admin"].includes(role ?? "")) throw new Error("Usage: npm run add-role -- <email> <patient|staff|admin> [staff sub-role] [--remove]");
await connectDatabase();
const { auth, users } = buildServices({ seedDemoData: false });
await users.init?.();
const existing = await auth.findUserByEmail(email);
if (!existing) throw new Error(`No account with that email. Nothing was changed. (New accounts: npm run seed -- --${role === "admin" ? "admin" : "staff"})`);
const typed = role as "patient" | "staff" | "admin";
const user = remove
  ? await auth.revokeRole(email, typed)
  : typed === "patient" ? await auth.grantPatientRole(email)
  : typed === "staff" ? await auth.createStaff({ email, ...(staffRole ? { staffRole: staffRole as never } : {}) })
  : await auth.createAdmin({ email });
process.stdout.write(`${remove ? "Removed" : "Added"} the ${role} role ${remove ? "from" : "to"} ${user.name} (${user.id}), same account; roles now: ${user.roles?.join(", ")}\n`);
await disconnectDatabase();
