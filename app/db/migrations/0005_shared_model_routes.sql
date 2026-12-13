-- Platform-default model routes (workspace_id is null) must be readable by every workspace.
drop policy tenant_isolation on ops.model_routes;
create policy read_defaults_and_own on ops.model_routes for select
  using (workspace_id is null or workspace_id = core.current_workspace());
create policy write_own on ops.model_routes for all
  using (workspace_id = core.current_workspace()) with check (workspace_id = core.current_workspace());
