"use client";
import { useActionState, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { sendMagicLink, signIn } from "@/modules/auth/actions";
import { initialActionState } from "@/lib/validation/forms";

export function LoginForm({ next }: { next?: string }) {
  const [mode, setMode] = useState<"password" | "link">("password");
  const [pwState, pwAction] = useActionState(signIn, initialActionState);
  const [linkState, linkAction] = useActionState(sendMagicLink, initialActionState);

  return (
    <Card>
      <CardContent className="p-6">
        {mode === "password" ? (
          <form action={pwAction} className="grid gap-4">
            <input type="hidden" name="next" value={next ?? ""} />
            <Field label="Email" name="email" state={pwState}>
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </Field>
            <Field label="Password" name="password" state={pwState}>
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </Field>
            <FormMessage state={pwState} />
            <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
          </form>
        ) : (
          <form action={linkAction} className="grid gap-4">
            <Field label="Email" name="email" state={linkState}>
              <Input id="email" name="email" type="email" autoComplete="email" required />
            </Field>
            <FormMessage state={linkState} />
            <SubmitButton pendingLabel="Sending…">Email me a sign-in link</SubmitButton>
          </form>
        )}
        <Button
          variant="link"
          size="sm"
          className="mt-3 w-full"
          onClick={() => setMode(mode === "password" ? "link" : "password")}
        >
          {mode === "password" ? "Sign in with an email link instead" : "Sign in with a password instead"}
        </Button>
      </CardContent>
    </Card>
  );
}
