import type { Enums } from "@/types/database";

/** Enum values as runtime tuples (kept in sync with the database enums by the type checker). */
const tuple = <T extends string>() => <const A extends readonly T[]>(values: A & ([T] extends [A[number]] ? unknown : never)) => values;

export const Constants = {
  org_role: tuple<Enums<"org_role">>()(["owner", "admin", "operations_manager", "member"]),
  client_status: tuple<Enums<"client_status">>()(["active", "paused", "completed", "inactive"]),
  project_status: tuple<Enums<"project_status">>()(["planning", "active", "on_hold", "completed", "cancelled"]),
  priority_level: tuple<Enums<"priority_level">>()(["low", "medium", "high", "urgent"]),
  project_role: tuple<Enums<"project_role">>()(["project_manager", "specialist", "contributor", "viewer"]),
  task_status: tuple<Enums<"task_status">>()([
    "todo", "in_progress", "blocked", "internal_review", "awaiting_approval", "completed", "cancelled",
  ]),
  milestone_status: tuple<Enums<"milestone_status">>()(["pending", "in_progress", "completed", "missed", "cancelled"]),
  work_type: tuple<Enums<"work_type">>()(["execution", "meeting", "research", "reporting", "review", "other"]),
  service_types: [
    "Performance Marketing", "Google Ads", "Meta Ads", "SEO", "Content Marketing",
    "Social Media Management", "Website Development", "Ecommerce", "Creative Production", "Other",
  ] as const,
};
