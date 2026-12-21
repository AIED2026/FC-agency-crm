-- =============================================================================
-- Activity log v2: task reviews are logged, and comment/review events carry the
-- task title so feeds and notifications can name the task.
-- =============================================================================

create or replace function private.log_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entity   text  := tg_argv[0];
  v_row      jsonb := to_jsonb(coalesce(new, old));
  v_old      jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new      jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_org      uuid;
  v_project  uuid;
  v_old_diff jsonb := '{}'::jsonb;
  v_new_diff jsonb := '{}'::jsonb;
  v_action   text;
  v_key      text;
  v_task_title text;
begin
  -- Resolve organization and project for the row.
  case v_entity
    when 'project' then
      v_org := (v_row ->> 'organization_id')::uuid;
      v_project := (v_row ->> 'id')::uuid;
    when 'client', 'organization_member' then
      v_org := (v_row ->> 'organization_id')::uuid;
    when 'project_member', 'ad_account_mapping' then
      v_project := (v_row ->> 'project_id')::uuid;
      v_org := private.project_org(v_project);
    when 'comment', 'review' then
      select t.organization_id, t.project_id, t.title into v_org, v_project, v_task_title
      from public.tasks t where t.id = (v_row ->> 'task_id')::uuid;
    else -- task, milestone, file
      v_org := (v_row ->> 'organization_id')::uuid;
      v_project := (v_row ->> 'project_id')::uuid;
  end case;

  -- Parent rows already gone (cascade from a tenant/project delete): log what we can.
  if v_org is null or not exists (select 1 from public.organizations where id = v_org) then
    return null;
  end if;
  if v_project is not null and not exists (select 1 from public.projects where id = v_project) then
    v_project := null;
  end if;

  -- Diff for updates; skip no-op updates.
  if tg_op = 'UPDATE' then
    for v_key in select jsonb_object_keys(v_new) loop
      if v_key <> all (private.activity_ignored_keys())
         and (v_old -> v_key) is distinct from (v_new -> v_key) then
        v_old_diff := v_old_diff || jsonb_build_object(v_key, v_old -> v_key);
        v_new_diff := v_new_diff || jsonb_build_object(v_key, v_new -> v_key);
      end if;
    end loop;
    if v_new_diff = '{}'::jsonb then
      return null;
    end if;
  end if;

  -- Choose the most meaningful action name.
  v_action := case
    when v_entity = 'task' and tg_op = 'UPDATE' then case
      when v_new_diff ? 'status' and v_new ->> 'status' = 'completed' then 'task.completed'
      when v_new_diff ? 'assigned_to' then 'task.reassigned'
      when v_new_diff ? 'due_date' then 'task.deadline_changed'
      when v_new_diff ? 'status' then 'task.status_changed'
      else 'task.updated' end
    when v_entity = 'project' and tg_op = 'UPDATE' then case
      when v_new_diff ? 'status' then 'project.status_changed'
      when v_new_diff ? 'deadline' then 'project.deadline_changed'
      when v_new_diff ? 'archived_at' and v_new ->> 'archived_at' is not null then 'project.archived'
      else 'project.updated' end
    when v_entity = 'milestone' and tg_op = 'UPDATE' and v_new_diff ? 'status'
      and v_new ->> 'status' = 'completed' then 'milestone.completed'
    when v_entity = 'comment' and tg_op = 'INSERT' then 'comment.added'
    when v_entity = 'comment' and tg_op = 'UPDATE' and v_new_diff ? 'deleted_at'
      and v_new ->> 'deleted_at' is not null then 'comment.deleted'
    when v_entity = 'comment' and tg_op = 'UPDATE' then 'comment.edited'
    when v_entity = 'review' and tg_op = 'INSERT' then 'review.' || (v_new ->> 'status')
    when v_entity = 'file' and tg_op = 'INSERT' then 'file.uploaded'
    when v_entity = 'file' and tg_op = 'DELETE' then 'file.deleted'
    when v_entity = 'project_member' and tg_op = 'INSERT' then 'project_member.added'
    when v_entity = 'project_member' and tg_op = 'DELETE' then 'project_member.removed'
    when v_entity = 'ad_account_mapping' and tg_op = 'INSERT' then 'ad_account.connected'
    when v_entity = 'ad_account_mapping' and tg_op = 'DELETE' then 'ad_account.disconnected'
    else v_entity || '.' || case tg_op when 'INSERT' then 'created' when 'UPDATE' then 'updated' else 'deleted' end
  end;

  insert into public.activity_events
    (organization_id, project_id, actor_id, entity_type, entity_id, action, old_values, new_values, metadata)
  values (
    v_org,
    v_project,
    auth.uid(),
    v_entity,
    (v_row ->> 'id')::uuid,
    v_action,
    case tg_op when 'UPDATE' then v_old_diff when 'DELETE' then v_old end,
    case tg_op when 'UPDATE' then v_new_diff when 'INSERT' then v_new end,
    jsonb_strip_nulls(jsonb_build_object(
      'title', coalesce(v_row ->> 'title', v_row ->> 'project_name', v_row ->> 'client_name', v_row ->> 'file_name', v_task_title),
      'task_id', v_row ->> 'task_id'
    ))
  );
  return null;
end;
$$;

create trigger log_task_reviews after insert or update on public.task_reviews
  for each row execute function private.log_activity('review');
