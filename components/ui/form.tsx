"use client";
import * as React from "react";
import { useFormStatus } from "react-dom";
import { Button, type ButtonProps } from "./button";
import { Label } from "./input";
import { cn } from "@/lib/utils";
import type { ActionState } from "@/lib/validation/forms";

export function SubmitButton({ children, pendingLabel, ...props }: ButtonProps & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || props.disabled} {...props}>
      {pending ? (pendingLabel ?? "Saving…") : children}
    </Button>
  );
}

export function Field({
  label, name, state, hint, className, children,
}: {
  label: string; name: string; state?: ActionState; hint?: string; className?: string; children: React.ReactNode;
}) {
  const errors = state?.fieldErrors?.[name];
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={name}>{label}</Label>
      {children}
      {hint && !errors && <p className="text-xs text-muted-foreground">{hint}</p>}
      {errors?.map((e) => (
        <p key={e} className="text-xs text-destructive">{e}</p>
      ))}
    </div>
  );
}

export function FormMessage({ state }: { state: ActionState }) {
  if (!state.message) return null;
  return (
    <p role="status" className={cn("text-sm", state.ok ? "text-emerald-600" : "text-destructive")}>
      {state.message}
    </p>
  );
}
