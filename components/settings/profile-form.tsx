"use client";
import { useActionState } from "react";
import { Input } from "@/components/ui/input";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { initialActionState } from "@/lib/validation/forms";
import { updateProfile } from "@/modules/settings/actions";

type Props = { fullName: string; jobTitle: string | null; phone: string | null; whatsappOptIn: boolean; whatsappAvailable: boolean };

export function ProfileForm({ fullName, jobTitle, phone, whatsappOptIn, whatsappAvailable }: Props) {
  const [state, formAction] = useActionState(updateProfile, initialActionState);
  return (
    <form action={formAction} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" name="full_name" state={state}>
          <Input id="full_name" name="full_name" defaultValue={fullName} required />
        </Field>
        <Field label="Job title" name="job_title" state={state}>
          <Input id="job_title" name="job_title" defaultValue={jobTitle ?? ""} />
        </Field>
      </div>
      <Field label="Mobile number" name="phone_e164" state={state} hint="International format with country code, e.g. +919876543210.">
        <Input id="phone_e164" name="phone_e164" type="tel" defaultValue={phone ?? ""} placeholder="+919876543210" />
      </Field>
      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" name="whatsapp_opt_in" defaultChecked={whatsappOptIn} className="mt-0.5 size-4" />
        <span>
          Send me work notifications on WhatsApp.
          <span className="block text-xs text-muted-foreground">
            You can withdraw this at any time here or by replying STOP.
            {!whatsappAvailable && " WhatsApp delivery is not configured for this workspace yet."}
          </span>
        </span>
      </label>
      <div className="flex items-center gap-3">
        <SubmitButton>Save profile</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
