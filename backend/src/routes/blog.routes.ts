import express, { Router, type RequestHandler, type Response } from "express";
import { BLOG_LIMITS } from "../../../src/lib/blog.ts";
import type { Services } from "../container.js";
import { requireJson, requireUser } from "../middleware/auth.js";
import { BlogError, type PostInput } from "../services/blog.js";
import { bad } from "./http.js";

const requireAdmin: RequestHandler = (req, res, next) => {
  if (req.user?.role !== "admin") return void bad(res, 403, "FORBIDDEN", "Only blog administrators can manage posts");
  res.set("Cache-Control", "no-store");
  next();
};
const sendBlogError = (res: Response, error: unknown) => {
  if (!(error instanceof BlogError)) throw error;
  bad(res, error.status, "BLOG", error.message);
};

export function blogRouter(getServices: () => Promise<Services>) {
  const router = Router();
  const admin = [requireUser, requireAdmin];
  const audit = async (title: string, detail: string, actor: string) => {
    const { runner } = await getServices();
    await runner.runAction("recordAccessEvent", [{ action: title, detail, actor }], { id: "system", name: actor, role: "staff" }, { internal: true });
  };

  router.get("/images/:id", async (req, res) => {
    const image = await (await getServices()).blog.getImage(String(req.params.id));
    if (!image) return void bad(res, 404, "NOT_FOUND", "Image not found");
    res.set({ "Content-Type": image.mime, "Cache-Control": "public, max-age=31536000, immutable", "Cross-Origin-Resource-Policy": "cross-origin" });
    res.send(image.data);
  });

  router.get("/admin/posts", ...admin, async (_req, res) => {
    res.json({ data: { posts: await (await getServices()).blog.listAll() } });
  });
  router.get("/admin/posts/:id", ...admin, async (req, res) => {
    try { res.json({ data: { post: await (await getServices()).blog.get(String(req.params.id)) } }); }
    catch (error) { sendBlogError(res, error); }
  });
  const save = (isNew: boolean): RequestHandler => async (req, res) => {
    try {
      const post = await (await getServices()).blog.write((req.body ?? {}) as PostInput, req.user!.name, isNew ? undefined : String(req.params.id));
      await audit("Blog post saved", `${post.slug}: ${post.status}${post.publishAt ? ` at ${post.publishAt}` : ""}`, req.user!.name);
      res.status(isNew ? 201 : 200).json({ data: { post } });
    } catch (error) { sendBlogError(res, error); }
  };
  router.post("/admin/posts", ...admin, requireJson, save(true));
  router.put("/admin/posts/:id", ...admin, requireJson, save(false));
  router.delete("/admin/posts/:id", ...admin, async (req, res) => {
    try {
      const post = await (await getServices()).blog.remove(String(req.params.id));
      await audit("Blog post deleted", post.slug, req.user!.name);
      res.json({ data: { ok: true } });
    } catch (error) { sendBlogError(res, error); }
  });
  router.put("/admin/images", ...admin, express.raw({ type: "image/*", limit: BLOG_LIMITS.imageBytes + 1024 }), async (req, res) => {
    try { res.status(201).json({ data: { url: await (await getServices()).blog.addImage(req.body) } }); }
    catch (error) { sendBlogError(res, error); }
  });
  return router;
}
