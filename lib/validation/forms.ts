import { z } from "zod";

export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

export const initialActionState: ActionState = { ok: false };

/** FormData -> plain object. Empty strings become undefined so optional fields validate. */
export function formDataToObject(formData: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("$ACTION")) continue; // React internals
    if (typeof value !== "string") continue;
    const v = value.trim();
    out[key] = v === "" ? undefined : v;
  }
  return out;
}

export function parseForm<T extends z.ZodType>(schema: T, formData: FormData):
  | { success: true; data: z.infer<T> }
  | { success: false; state: ActionState } {
  const result = schema.safeParse(formDataToObject(formData));
  if (result.success) return { success: true, data: result.data };
  return {
    success: false,
    state: {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: z.flattenError(result.error).fieldErrors as Record<string, string[]>,
    },
  };
}

/** Turn a PostgREST/Postgres error into a message that is safe to show a user. */
export function dbErrorToState(error: { code?: string; message?: string } | null): ActionState {
  if (!error) return { ok: true };
  switch (error.code) {
    case "42501":
      // RLS rejections are generic; trigger-raised 42501s carry a readable message.
      return {
        ok: false,
        message: error.message?.includes("row-level security")
          ? "You don't have permission to do that."
          : (error.message ?? "You don't have permission to do that."),
      };
    case "23505":
      return { ok: false, message: "A record with these details already exists." };
    case "23514": // check constraints and integrity triggers
      return { ok: false, message: error.message?.includes("violates check constraint") ? "Some values are not allowed." : error.message };
    case "23503":
      return { ok: false, message: "A related record no longer exists." };
    default:
      return { ok: false, message: "Something went wrong. Please try again." };
  }
}
