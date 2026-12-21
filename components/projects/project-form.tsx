"use client";
import { useActionState } from "react";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field, FormMessage, SubmitButton } from "@/components/ui/form";
import { initialActionState } from "@/lib/validation/forms";
import { Constants } from "@/lib/validation/constants";
import { humanize } from "@/lib/utilities/format";
import { createProject, updateProject } from "@/modules/projects/actions";

type Props = {
  clients: { id: string; client_name: string }[];
  members: { userId: string; name: string }[];
  defaultClientId?: string;
  /** When given, the form edits this project instead of creating one. */
  project?: {
    id: string; client_id: string; project_name: string; project_code: string | null; description: string | null;
    service_type: string; start_date: string | null; deadline: string | null; priority: string; status: string;
    project_manager_id: string | null;
  };
};

export function ProjectForm({ clients, members, defaultClientId, project }: Props) {
  const [state, formAction] = useActionState(project ? updateProject.bind(null, project.id) : createProject, initialActionState);
  const p = project;
  return (
    <form action={formAction} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <Field label="Project name" name="project_name" state={state}>
          <Input id="project_name" name="project_name" defaultValue={p?.project_name} required />
        </Field>
        <Field label="Project code" name="project_code" state={state}>
          <Input id="project_code" name="project_code" defaultValue={p?.project_code ?? ""} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Client" name="client_id" state={state}>
          <Select id="client_id" name="client_id" defaultValue={p?.client_id ?? defaultClientId ?? ""} required>
            <option value="" disabled>Select a client</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.client_name}</option>)}
          </Select>
        </Field>
        <Field label="Service type" name="service_type" state={state}>
          <Select id="service_type" name="service_type" defaultValue={p?.service_type ?? "Other"}>
            {Constants.service_types.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Description" name="description" state={state}>
        <Textarea id="description" name="description" rows={3} defaultValue={p?.description ?? ""} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Start date" name="start_date" state={state}>
          <Input id="start_date" name="start_date" type="date" defaultValue={p?.start_date ?? ""} />
        </Field>
        <Field label="Deadline" name="deadline" state={state}>
          <Input id="deadline" name="deadline" type="date" defaultValue={p?.deadline ?? ""} />
        </Field>
        <Field label="Priority" name="priority" state={state}>
          <Select id="priority" name="priority" defaultValue={p?.priority ?? "medium"}>
            {Constants.priority_level.map((p) => <option key={p} value={p}>{humanize(p)}</option>)}
          </Select>
        </Field>
        <Field label="Status" name="status" state={state}>
          <Select id="status" name="status" defaultValue={p?.status ?? "planning"}>
            {Constants.project_status.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Project manager" name="project_manager_id" state={state} hint="Automatically added to the project team.">
        <Select id="project_manager_id" name="project_manager_id" defaultValue={p?.project_manager_id ?? ""}>
          <option value="">— Assign later —</option>
          {members.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
        </Select>
      </Field>
      <div className="flex items-center gap-3">
        <SubmitButton>{p ? "Save changes" : "Create project"}</SubmitButton>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
