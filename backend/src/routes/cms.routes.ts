import { Router, type Request, type RequestHandler, type Response } from "express";
import { z } from "zod";
import { collectionDef, type SubmissionKind } from "../../../src/lib/cms/collections.ts";
import { ADMIN_ROLES, adminMay, type AdminRole, type Permission } from "../../../src/lib/cms/schema.ts";
import type { Services } from "../container.js";
import { requireJson, requireUser } from "../middleware/auth.js";
import { AuthError } from "../services/auth.js";
import { CmsError } from "../services/cms.js";
import { bad } from "./http.js";

export const may = (req: Request, permission: Permission) => req.user?.role === "admin" && adminMay(req.user.adminRole, permission);
/** Lets through a signed-in website admin whose role includes the permission. */
export const requirePermission = (permission: Permission): RequestHandler[] => [requireUser, (req, res, next) => {
  if (!may(req, permission)) return void bad(res, 403, "FORBIDDEN", "Your admin role does not allow this");
  res.set("Cache-Control", "no-store");
  next();
}];

/** The visitor's address as reported by the platform; used only to limit repeated form sends (stored hashed). */
const senderOf = (req: Request) => String(req.headers["x-real-ip"] ?? req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "unknown").split(",")[0].trim();

const newAdmin = z.object({ email: z.string().min(3).max(254), name: z.string().max(100).optional(), password: z.string().max(200).optional(), adminRole: z.enum(["super", "editor", "hr", "support"]), existing: z.boolean().optional() });

export function cmsRouter(getServices: () => Promise<Services>) {
  const router = Router();
  const audit = async (action: string, detail: string, actor: string) => {
    const { runner } = await getServices();
    await runner.runAction("recordAccessEvent", [{ action, detail, actor }], { id: "system", name: actor, role: "staff" }, { internal: true });
  };
  const handle = (work: (req: Request, res: Response, services: Services) => Promise<void>): RequestHandler => async (req, res) => {
    try { await work(req, res, await getServices()); }
    catch (error) {
      if (error instanceof CmsError || error instanceof AuthError) return void bad(res, error.status, "CMS", error.message);
      throw error;
    }
  };
  const param = (req: Request, name: string) => String(req.params[name]);

  // ── public forms ──
  router.post("/enquiries", requireJson, handle(async (req, res, { cms }) => { await cms.enquire(req.body, senderOf(req)); res.status(201).json({ data: { ok: true } }); }));
  router.post("/applications", requireJson, handle(async (req, res, { cms }) => { await cms.apply(req.body, senderOf(req)); res.status(201).json({ data: { ok: true } }); }));

  // ── pages ──
  const content = requirePermission("content");
  router.get("/admin/pages/:key", ...content, handle(async (req, res, { cms }) => { res.json({ data: { page: await cms.getPage(param(req, "key")) } }); }));
  router.put("/admin/pages/:key", ...content, requireJson, handle(async (req, res, { cms }) => {
    const page = await cms.savePage(param(req, "key"), req.body?.data, req.body?.seen, req.user!.name);
    await audit("Website page saved", page.key, req.user!.name);
    res.json({ data: { page } });
  }));
  router.delete("/admin/pages/:key", ...content, handle(async (req, res, { cms }) => {
    const page = await cms.resetPage(param(req, "key"));
    await audit("Website page reset to default", page.key, req.user!.name);
    res.json({ data: { page } });
  }));

  // ── lists: the permission depends on the list (openings belong to careers) ──
  const listAccess: RequestHandler[] = [requireUser, (req, res, next) => {
    const def = collectionDef(param(req, "list"));
    if (!may(req, def?.permission ?? "team")) return void bad(res, 403, "FORBIDDEN", "Your admin role does not allow this");
    res.set("Cache-Control", "no-store");
    next();
  }];
  router.get("/admin/lists/:list", ...listAccess, handle(async (req, res, { cms }) => { res.json({ data: { items: await cms.listItems(param(req, "list")) } }); }));
  const saveItem = (isNew: boolean) => handle(async (req, res, { cms }) => {
    const item = await cms.saveItem(param(req, "list"), req.body ?? {}, req.user!.name, isNew ? undefined : param(req, "id"));
    await audit("Website entry saved", `${item.id}: ${item.published ? "published" : "draft"}`, req.user!.name);
    res.status(isNew ? 201 : 200).json({ data: { item } });
  });
  router.post("/admin/lists/:list", ...listAccess, requireJson, saveItem(true));
  router.put("/admin/lists/:list/:id", ...listAccess, requireJson, saveItem(false));
  router.post("/admin/lists/:list/:id/move", ...listAccess, requireJson, handle(async (req, res, { cms }) => {
    await cms.moveItem(param(req, "list"), param(req, "id"), req.body?.direction === "up" ? "up" : "down");
    res.json({ data: { ok: true } });
  }));
  router.delete("/admin/lists/:list/:id", ...listAccess, handle(async (req, res, { cms }) => {
    const item = await cms.removeItem(param(req, "list"), param(req, "id"));
    await audit("Website entry deleted", item.id, req.user!.name);
    res.json({ data: { ok: true } });
  }));

  // ── inboxes ──
  for (const [path, kind, permission] of [["enquiries", "enquiry", "enquiries"], ["applications", "application", "careers"]] as Array<[string, SubmissionKind, Permission]>) {
    const access = requirePermission(permission);
    router.get(`/admin/${path}`, ...access, handle(async (_req, res, { cms }) => { res.json({ data: { entries: await cms.listSubmissions(kind) } }); }));
    router.put(`/admin/${path}/:id`, ...access, requireJson, handle(async (req, res, { cms }) => { res.json({ data: { entry: await cms.updateSubmission(kind, param(req, "id"), req.body ?? {}, req.user!.name) } }); }));
    router.delete(`/admin/${path}/:id`, ...access, handle(async (req, res, { cms }) => {
      const entry = await cms.removeSubmission(kind, param(req, "id"));
      await audit(`Website ${kind} deleted`, entry.id, req.user!.name);
      res.json({ data: { ok: true } });
    }));
  }
  router.get("/admin/applications/:id/resume", ...requirePermission("careers"), handle(async (req, res, { cms }) => {
    const file = await cms.resumeOf(param(req, "id"));
    await audit("CV downloaded", param(req, "id"), req.user!.name);
    res.set({ "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}` });
    res.send(file.data);
  }));

  // ── media library (pictures are shared with the blog) ──
  const media = requirePermission("media");
  router.get("/admin/media", ...media, handle(async (_req, res, { blog }) => { res.json({ data: { images: await blog.listImages() } }); }));
  router.delete("/admin/media/:id", ...media, handle(async (req, res, { blog, cms }) => {
    const id = param(req, "id");
    const url = `/api/v1/blog/images/${id}`;
    const used = [...await cms.references(url), ...await blog.references(url)];
    if (used.length) throw new CmsError(409, `This picture is in use (${used.slice(0, 3).join("; ")}). Replace it there first.`);
    await blog.removeImage(id);
    await audit("Picture deleted", id, req.user!.name);
    res.json({ data: { ok: true } });
  }));

  // ── who can use the panel (super admins only) ──
  const team = requirePermission("team");
  router.get("/admin/team", ...team, handle(async (_req, res, { auth }) => { res.json({ data: { admins: await auth.listAdmins() } }); }));
  router.post("/admin/team", ...team, requireJson, handle(async (req, res, { auth }) => {
    const body = newAdmin.safeParse(req.body);
    if (!body.success) throw new CmsError(400, "Enter an email address and choose a role");
    await auth.addAdmin(body.data);
    await audit("Website admin added", `${body.data.email}: ${body.data.adminRole}`, req.user!.name);
    res.status(201).json({ data: { ok: true } });
  }));
  router.put("/admin/team/:id", ...team, requireJson, handle(async (req, res, { auth }) => {
    const role = req.body?.adminRole as AdminRole;
    if (!ADMIN_ROLES.includes(role)) throw new CmsError(400, "Choose a role");
    if (param(req, "id") === req.user!.id) throw new CmsError(400, "Ask another super admin to change your own role");
    await auth.setAdminRole(param(req, "id"), role);
    await audit("Website admin role changed", `${param(req, "id")}: ${role}`, req.user!.name);
    res.json({ data: { ok: true } });
  }));
  router.delete("/admin/team/:id", ...team, handle(async (req, res, { auth }) => {
    if (param(req, "id") === req.user!.id) throw new CmsError(400, "You cannot remove your own access");
    await auth.removeAdmin(param(req, "id"));
    await audit("Website admin removed", param(req, "id"), req.user!.name);
    res.json({ data: { ok: true } });
  }));

  return router;
}
