/**
 * Notification types shown in the preferences screen. Keep in step with
 * private.notification_types() and private.notification_default() in
 * supabase/migrations/20261222000200_notifications.sql.
 */
export type NotificationChannel = "in_app" | "email" | "whatsapp";

export const NOTIFICATION_TYPES: { type: string; label: string; description: string; defaults: Record<NotificationChannel, boolean> }[] = [
  { type: "task_assigned", label: "Task assigned to me", description: "Someone assigns you a task.", defaults: { in_app: true, email: true, whatsapp: true } },
  { type: "review_requested", label: "Review requested", description: "A task you review moves to Ready for review.", defaults: { in_app: true, email: true, whatsapp: true } },
  { type: "review_completed", label: "Review completed", description: "Your task was approved, rejected or sent back.", defaults: { in_app: true, email: false, whatsapp: false } },
  { type: "mention", label: "Mentioned in a comment", description: "Someone @mentions you.", defaults: { in_app: true, email: true, whatsapp: false } },
  { type: "task_comment", label: "Comments on my tasks", description: "New comments on tasks you are assigned, review or created.", defaults: { in_app: true, email: false, whatsapp: false } },
  { type: "deadline_changed", label: "Deadline changed", description: "The due date of your task changes.", defaults: { in_app: true, email: false, whatsapp: false } },
  { type: "task_due_soon", label: "Task due tomorrow", description: "Daily reminder for tasks due tomorrow.", defaults: { in_app: true, email: false, whatsapp: false } },
  { type: "task_overdue", label: "Task overdue", description: "Your task passed its due date.", defaults: { in_app: true, email: true, whatsapp: true } },
  { type: "task_completed", label: "Task completed", description: "A task you created is completed.", defaults: { in_app: true, email: false, whatsapp: false } },
  { type: "task_blocked", label: "Task blocked", description: "A task in a project you manage is blocked.", defaults: { in_app: true, email: false, whatsapp: false } },
  { type: "milestone_due_soon", label: "Milestone due soon", description: "A milestone in a project you manage is due within two days.", defaults: { in_app: true, email: true, whatsapp: false } },
  { type: "added_to_project", label: "Added to a project", description: "You join a project team.", defaults: { in_app: true, email: true, whatsapp: false } },
  { type: "integration_error", label: "Integration problems", description: "Google Ads or Meta needs reconnecting (owners and admins).", defaults: { in_app: true, email: true, whatsapp: false } },
];

export const CHANNEL_LABELS: Record<NotificationChannel, string> = { in_app: "In app", email: "Email", whatsapp: "WhatsApp" };
