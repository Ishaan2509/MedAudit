// Browser calls for the website admin screens. The server checks every one against the admin's role.
import type { CmsItem, CollectionKey, Submission } from "./cms/collections.ts";
import type { PageKey } from "./cms/pages.ts";
import type { AdminRole, Content } from "./cms/schema.ts";
import { API_BASE, apiCall } from "./remote.ts";

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });
const id = encodeURIComponent;
const fresh: RequestInit = { cache: "no-store" };

export interface AdminPage { key: PageKey; data: Content; updatedAt?: string; updatedBy?: string }
export const getAdminPage = (key: string) => apiCall<{ page: AdminPage }>(`/site/admin/pages/${id(key)}`, fresh);
export const saveAdminPage = (key: string, data: Content, seen?: string) => apiCall<{ page: AdminPage }>(`/site/admin/pages/${id(key)}`, json("PUT", { data, seen }));
export const resetAdminPage = (key: string) => apiCall<{ page: AdminPage }>(`/site/admin/pages/${id(key)}`, { method: "DELETE" });

export const listAdminItems = (list: CollectionKey) => apiCall<{ items: CmsItem[] }>(`/site/admin/lists/${list}`, fresh);
export const saveAdminItem = (list: CollectionKey, body: { data: Content; published: boolean; seen?: string }, itemId?: string) =>
  apiCall<{ item: CmsItem }>(itemId ? `/site/admin/lists/${list}/${id(itemId)}` : `/site/admin/lists/${list}`, json(itemId ? "PUT" : "POST", body));
export const moveAdminItem = (list: CollectionKey, itemId: string, direction: "up" | "down") => apiCall(`/site/admin/lists/${list}/${id(itemId)}/move`, json("POST", { direction }));
export const deleteAdminItem = (list: CollectionKey, itemId: string) => apiCall<{ ok: boolean }>(`/site/admin/lists/${list}/${id(itemId)}`, { method: "DELETE" });

export type Inbox = "enquiries" | "applications";
export const listInbox = (inbox: Inbox) => apiCall<{ entries: Submission[] }>(`/site/admin/${inbox}`, fresh);
export const updateInbox = (inbox: Inbox, entryId: string, patch: { status?: string; note?: string }) => apiCall<{ entry: Submission }>(`/site/admin/${inbox}/${id(entryId)}`, json("PUT", patch));
export const deleteInbox = (inbox: Inbox, entryId: string) => apiCall<{ ok: boolean }>(`/site/admin/${inbox}/${id(entryId)}`, { method: "DELETE" });
export const resumeUrl = (entryId: string) => `${API_BASE}/site/admin/applications/${id(entryId)}/resume`;

export interface MediaImage { id: string; url: string; createdAt: string }
export const listMedia = () => apiCall<{ images: MediaImage[] }>("/site/admin/media", fresh);
export const deleteMedia = (imageId: string) => apiCall<{ ok: boolean }>(`/site/admin/media/${id(imageId)}`, { method: "DELETE" });

export interface AdminAccount { id: string; name: string; email: string; adminRole: AdminRole; mfa: boolean; createdAt: number }
export const listAdmins = () => apiCall<{ admins: AdminAccount[] }>("/site/admin/team", fresh);
export const addAdmin = (body: { email: string; name: string; password: string; adminRole: AdminRole; existing: boolean }) => apiCall<{ ok: boolean }>("/site/admin/team", json("POST", body.existing ? { email: body.email, adminRole: body.adminRole, existing: true } : body));
export const setAdminRole = (userId: string, adminRole: AdminRole) => apiCall<{ ok: boolean }>(`/site/admin/team/${id(userId)}`, json("PUT", { adminRole }));
export const removeAdmin = (userId: string) => apiCall<{ ok: boolean }>(`/site/admin/team/${id(userId)}`, { method: "DELETE" });
