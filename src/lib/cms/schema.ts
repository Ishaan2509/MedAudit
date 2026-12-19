// The content model shared by the API (validation), the admin panel (forms) and the public pages (defaults).
// Framework-free. Every editable value is plain text, a number, a yes/no, a list or an address: never HTML, so
// nothing typed into the admin panel can inject markup into a public page.
import { safeImage, safeLink } from "../blog.ts";

export type FieldType = "text" | "textarea" | "email" | "link" | "image" | "video" | "date" | "boolean" | "select" | "lines" | "group";
export interface Field {
  name: string;
  label: string;
  type: FieldType;
  /** Longest text, or most entries for lines and groups. */
  max?: number;
  required?: boolean;
  options?: string[];
  help?: string;
  /** The fields of each entry in a group. */
  fields?: Field[];
  default?: unknown;
  /** Heading shown above this field in the admin form. */
  section?: string;
}
// Content is defined by the field lists, not by TypeScript interfaces, so it is typed loosely where it is read.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Content = Record<string, any>;

// ── admin roles ──
export type AdminRole = "super" | "editor" | "hr" | "support";
export const ADMIN_ROLES: AdminRole[] = ["super", "editor", "hr", "support"];
export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = { super: "Super admin", editor: "Content editor", hr: "Careers manager", support: "Enquiry support" };
export const ADMIN_ROLE_HELP: Record<AdminRole, string> = {
  super: "Everything, including who else can use this panel",
  editor: "Pages, services, blog, clients, testimonials, FAQs and media",
  hr: "Job openings and applications",
  support: "Contact-form enquiries",
};
export type Permission = "content" | "blog" | "media" | "careers" | "enquiries" | "team";
const PERMISSIONS: Record<AdminRole, Permission[]> = {
  super: ["content", "blog", "media", "careers", "enquiries", "team"],
  editor: ["content", "blog", "media"],
  hr: ["careers"],
  support: ["enquiries"],
};
/** Admin accounts made before these roles existed act as super admin. */
export const adminMay = (role: AdminRole | undefined, permission: Permission) => PERMISSIONS[role ?? "super"].includes(permission);

// ── validation ──
export const safeVideo = (value: string) => /^https:\/\/[^\s"'<>]+$/i.test(value) || /^\/onboarding\/[\w.-]+\.(mp4|webm)$/i.test(value);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_MAX: Partial<Record<FieldType, number>> = { text: 200, textarea: 6000, email: 254, link: 500, image: 2000, video: 2000, lines: 40, group: 40 };

const line = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
const block = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim().slice(0, max) : "");

/** Rebuilds a value from untrusted input, keeping only the declared fields. Problems are reported in plain words. */
export function cleanContent(fields: Field[], input: unknown, path = ""): { data: Content; errors: string[] } {
  const source = (input && typeof input === "object" && !Array.isArray(input) ? input : {}) as Content;
  const data: Content = {};
  const errors: string[] = [];
  for (const field of fields) {
    const raw = source[field.name];
    const label = `${path}${field.label}`;
    const max = field.max ?? DEFAULT_MAX[field.type] ?? 200;
    let value: unknown;
    if (field.type === "boolean") value = raw === true;
    else if (field.type === "lines") value = (Array.isArray(raw) ? raw : []).map((item) => line(item, 400)).filter(Boolean).slice(0, max);
    else if (field.type === "group") {
      value = (Array.isArray(raw) ? raw : []).slice(0, max).map((entry, index) => {
        const inner = cleanContent(field.fields ?? [], entry, `${label} ${index + 1} → `);
        errors.push(...inner.errors);
        return inner.data;
      });
    } else {
      const text = field.type === "textarea" ? block(raw, max) : line(raw, max);
      value = text;
      if (text) {
        if (field.type === "email" && !EMAIL.test(text)) errors.push(`${label}: enter a valid email address`);
        if (field.type === "link" && !safeLink(text)) errors.push(`${label}: use an address starting with https://, mailto: or / for a page on this site`);
        if (field.type === "image" && !safeImage(text)) errors.push(`${label}: upload a picture, or use an https address`);
        if (field.type === "video" && !safeVideo(text)) errors.push(`${label}: use an https video address (MP4, YouTube or Vimeo)`);
        if (field.type === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(text)))) errors.push(`${label}: choose a valid date`);
        if (field.type === "select" && !field.options?.includes(text)) errors.push(`${label}: choose one of ${field.options?.join(", ")}`);
      }
    }
    if (field.required && (value === "" || value === false || (Array.isArray(value) && !value.length))) errors.push(`${label} is required`);
    data[field.name] = value;
  }
  return { data, errors: [...new Set(errors)] };
}

/** Empty values for a form, or the built-in text for a page nobody has edited yet. */
export function defaultsOf(fields: Field[]): Content {
  return Object.fromEntries(fields.map((field) => [field.name, structuredClone(field.default ?? (field.type === "boolean" ? false : field.type === "lines" || field.type === "group" ? [] : ""))]));
}
/** Stored values over the defaults, so fields added later still have text. A value the admin cleared stays empty. */
export const mergeContent = (fields: Field[], stored: Content | undefined): Content => ({ ...defaultsOf(fields), ...(stored ?? {}) });
/** Splits a textarea on blank lines. */
export const paragraphs = (text: string | undefined) => (text ?? "").split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
