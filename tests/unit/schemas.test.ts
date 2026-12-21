import { describe, expect, it } from "vitest";
import { clientSchema, inviteSchema, projectMemberSchema, projectSchema, taskSchema, workLogSchema } from "@/lib/validation/schemas";
import { dbErrorToState, formDataToObject, parseForm } from "@/lib/validation/forms";

const ID = "3f2b8a4c-1d2e-4f5a-9b6c-7d8e9f0a1b2c";

describe("form parsing", () => {
  it("drops empty strings so optional fields validate", () => {
    const fd = new FormData();
    fd.set("client_name", "  Acme  ");
    fd.set("website", "");
    expect(formDataToObject(fd)).toEqual({ client_name: "Acme", website: undefined });
  });

  it("returns field errors for invalid input", () => {
    const fd = new FormData();
    fd.set("client_name", "");
    fd.set("contact_email", "not-an-email");
    const result = parseForm(clientSchema, fd);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.state.fieldErrors?.client_name).toBeDefined();
      expect(result.state.fieldErrors?.contact_email).toBeDefined();
    }
  });
});

describe("projectSchema", () => {
  const base = { client_id: ID, project_name: "Search Q1" };
  it("applies restrictive defaults", () => {
    expect(projectSchema.parse(base)).toMatchObject({ status: "planning", priority: "medium", service_type: "Other" });
  });
  it("rejects a deadline before the start date", () => {
    const r = projectSchema.safeParse({ ...base, start_date: "2026-12-10", deadline: "2026-12-01" });
    expect(r.success).toBe(false);
  });
  it("rejects unknown service types", () => {
    expect(projectSchema.safeParse({ ...base, service_type: "Crypto" }).success).toBe(false);
  });
});

describe("taskSchema", () => {
  it("coerces estimated hours and validates dates", () => {
    expect(taskSchema.parse({ project_id: ID, title: "Write ads", estimated_hours: "2.5" }).estimated_hours).toBe(2.5);
    expect(taskSchema.safeParse({ project_id: ID, title: "x", start_date: "2026-12-05", due_date: "2026-12-01" }).success).toBe(false);
  });
});

describe("projectMemberSchema", () => {
  it("grants no ads access unless boxes are ticked", () => {
    const m = projectMemberSchema.parse({ project_id: ID, user_id: ID });
    expect(m).toMatchObject({ role: "contributor", can_view_ads: false, can_export_ads: false });
  });
  it("requires view access for export", () => {
    expect(projectMemberSchema.safeParse({ project_id: ID, user_id: ID, can_export_ads: "on" }).success).toBe(false);
    expect(projectMemberSchema.safeParse({ project_id: ID, user_id: ID, can_view_ads: "on", can_export_ads: "on" }).success).toBe(true);
  });
});

describe("inviteSchema", () => {
  it("never allows inviting an owner", () => {
    expect(inviteSchema.safeParse({ email: "a@b.co", full_name: "A", role: "owner" }).success).toBe(false);
  });
});

describe("workLogSchema", () => {
  it("bounds time spent to a single day", () => {
    const base = { project_id: ID, work_date: "2026-12-21", description: "Reporting" };
    expect(workLogSchema.safeParse({ ...base, time_spent_minutes: "0" }).success).toBe(false);
    expect(workLogSchema.safeParse({ ...base, time_spent_minutes: "1441" }).success).toBe(false);
    expect(workLogSchema.parse({ ...base, time_spent_minutes: "45" }).time_spent_minutes).toBe(45);
  });
});

describe("dbErrorToState", () => {
  it("hides raw RLS errors", () => {
    expect(dbErrorToState({ code: "42501", message: 'new row violates row-level security policy for table "tasks"' }).message)
      .toBe("You don't have permission to do that.");
  });
  it("passes through readable trigger messages", () => {
    expect(dbErrorToState({ code: "23514", message: "assignee does not have access to this project" }).message)
      .toBe("assignee does not have access to this project");
  });
  it("does not leak unknown errors", () => {
    expect(dbErrorToState({ code: "XX000", message: "internal detail" }).message).toBe("Something went wrong. Please try again.");
  });
});
