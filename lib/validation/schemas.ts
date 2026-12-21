import { z } from "zod";
import { Constants } from "./constants";

const id = z.guid("Invalid selection");
const optionalId = id.optional();
const optionalText = (max: number) => z.string().max(max).optional();
const isoDate = z.iso.date("Use a valid date");
const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("false")])
  .optional()
  .transform((v) => v === "on" || v === "true");

export const clientSchema = z.object({
  client_name: z.string().min(1, "Client name is required").max(200),
  client_code: optionalText(32),
  industry: optionalText(120),
  website: z.url("Enter a full URL, e.g. https://example.com").optional(),
  contact_name: optionalText(200),
  contact_email: z.email("Enter a valid email").optional(),
  contact_phone: optionalText(32),
  account_manager_id: optionalId,
  status: z.enum(Constants.client_status).default("active"),
  notes: optionalText(10000),
});

export const projectSchema = z
  .object({
    client_id: id,
    project_name: z.string().min(1, "Project name is required").max(200),
    project_code: optionalText(32),
    description: optionalText(10000),
    service_type: z.enum(Constants.service_types).default("Other"),
    start_date: isoDate.optional(),
    deadline: isoDate.optional(),
    priority: z.enum(Constants.priority_level).default("medium"),
    status: z.enum(Constants.project_status).default("planning"),
    project_manager_id: optionalId,
  })
  .refine((p) => !p.start_date || !p.deadline || p.deadline >= p.start_date, {
    path: ["deadline"],
    message: "Deadline must be on or after the start date",
  });

export const taskSchema = z
  .object({
    project_id: id,
    parent_task_id: optionalId,
    title: z.string().min(1, "Title is required").max(300),
    description: optionalText(20000),
    priority: z.enum(Constants.priority_level).default("medium"),
    status: z.enum(Constants.task_status).default("todo"),
    assigned_to: optionalId,
    reviewer_id: optionalId,
    start_date: isoDate.optional(),
    due_date: isoDate.optional(),
    estimated_hours: z.coerce.number().min(0).max(10000).optional(),
  })
  .refine((t) => !t.start_date || !t.due_date || t.due_date >= t.start_date, {
    path: ["due_date"],
    message: "Due date must be on or after the start date",
  });

export const taskStatusSchema = z.object({
  task_id: id,
  status: z.enum(Constants.task_status),
});

export const commentSchema = z.object({
  task_id: id,
  comment: z.string().min(1, "Write a comment").max(10000),
  parent_comment_id: optionalId,
});

export const checklistItemSchema = z.object({
  task_id: id,
  title: z.string().min(1).max(300),
});

export const workLogSchema = z.object({
  project_id: id,
  task_id: optionalId,
  work_date: isoDate,
  description: z.string().min(1, "Describe what you worked on").max(5000),
  time_spent_minutes: z.coerce.number().int().min(1, "At least 1 minute").max(1440, "At most 24 hours"),
  work_type: z.enum(Constants.work_type).default("execution"),
});

export const milestoneSchema = z.object({
  project_id: id,
  title: z.string().min(1, "Title is required").max(200),
  description: optionalText(5000),
  due_date: isoDate.optional(),
});

export const projectMemberSchema = z
  .object({
    project_id: id,
    user_id: id,
    role: z.enum(Constants.project_role).default("contributor"),
    can_view_ads: checkbox,
    can_export_ads: checkbox,
  })
  .refine((m) => !m.can_export_ads || m.can_view_ads, {
    path: ["can_export_ads"],
    message: "Export requires view access",
  });

export const inviteSchema = z.object({
  email: z.email("Enter a valid email"),
  full_name: z.string().min(1, "Name is required").max(200),
  role: z.enum(Constants.org_role).exclude(["owner"]).default("member"),
});

export const signInSchema = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
});

/** Editing an existing task: same rules as creating, minus the project (tasks can't move projects). */
export const taskUpdateSchema = z
  .object({
    task_id: id,
    title: z.string().min(1, "Title is required").max(300),
    description: optionalText(20000),
    priority: z.enum(Constants.priority_level),
    assigned_to: optionalId,
    reviewer_id: optionalId,
    start_date: isoDate.optional(),
    due_date: isoDate.optional(),
    estimated_hours: z.coerce.number().min(0).max(10000).optional(),
  })
  .refine((t) => !t.start_date || !t.due_date || t.due_date >= t.start_date, {
    path: ["due_date"],
    message: "Due date must be on or after the start date",
  });

export const reviewSchema = z
  .object({
    task_id: id,
    decision: z.enum(["approved", "changes_requested", "rejected"]),
    feedback: optionalText(5000),
    send_for_approval: checkbox,
  })
  .refine((r) => r.decision === "approved" || !!r.feedback, {
    path: ["feedback"],
    message: "Explain what needs to change",
  });

export const ATTACHMENT_FOLDERS = ["tasks", "creatives", "reports", "documents"] as const;
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export const attachmentSchema = z.object({
  project_id: id,
  entity_type: z.enum(["project", "task", "creative", "report", "document"]),
  entity_id: id,
  file_name: z.string().min(1).max(255),
  storage_path: z.string().min(1).max(1024),
  mime_type: z.string().max(255).optional(),
  file_size: z.coerce.number().int().min(0).max(MAX_UPLOAD_BYTES).optional(),
});

export const profileSchema = z
  .object({
    full_name: z.string().min(1, "Name is required").max(200),
    job_title: optionalText(120),
    phone_e164: z
      .string()
      .regex(/^\+[1-9][0-9]{6,14}$/, "Use international format, e.g. +919876543210")
      .optional(),
    whatsapp_opt_in: checkbox,
  })
  .refine((p) => !p.whatsapp_opt_in || !!p.phone_e164, {
    path: ["phone_e164"],
    message: "Add a phone number to receive WhatsApp messages",
  });

export const organizationSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  timezone: z.string().min(1).max(64).refine((tz) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown timezone"),
  currency: z.string().regex(/^[A-Z]{3}$/, "Use a 3-letter currency code, e.g. INR"),
});
