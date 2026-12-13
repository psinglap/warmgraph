-- 1. Open-source models are the default. Claude is used first only when the workspace connects an
--    Anthropic key (the router moves anthropic routes to the front when it finds one) or picks Quality.
-- 2. Row-level security is enabled but no longer FORCED. The table owner (the role that runs migrations,
--    e.g. neondb_owner on Neon) bypasses RLS as owner, so no BYPASSRLS role is needed. The app role
--    (warmgraph_app) is not the owner, so every query it makes is still limited to one workspace.

delete from ops.model_routes where workspace_id is null;

insert into ops.model_routes (workspace_id, task, mode, provider, model, priority)
select null::uuid, t.task, 'economy'::core.model_mode, r.provider, r.model, r.priority
from (values ('classify'),('draft'),('long'),('research')) t(task)
cross join (values ('groq','openai/gpt-oss-120b',0), ('cerebras','gpt-oss-120b',1),
                   ('openrouter','openai/gpt-oss-120b',2), ('ollama','gpt-oss:20b',3)) r(provider, model, priority)
union all
select null::uuid, task, 'economy'::core.model_mode, 'anthropic', model, 4 from (values ('classify','claude-haiku-5-5'),('draft','claude-haiku-5-5'),
       ('long','claude-sonnet-5-5'),('research','claude-sonnet-5-5')) a(task, model)
union all
select null::uuid, task, 'quality'::core.model_mode, 'anthropic', model, 0 from (values ('classify','claude-haiku-5-5'),('draft','claude-sonnet-5-5'),
       ('long','claude-sonnet-5-5'),('research','claude-opus-5-5')) q(task, model)
union all
select null::uuid, t.task, 'quality'::core.model_mode, r.provider, r.model, r.priority
from (values ('classify'),('draft'),('long'),('research')) t(task)
cross join (values ('groq','openai/gpt-oss-120b',1), ('cerebras','gpt-oss-120b',2), ('openrouter','openai/gpt-oss-120b',3)) r(provider, model, priority);

do $$
declare r record;
begin
  for r in select n.nspname, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where c.relforcerowsecurity and c.relkind in ('r','p')
             and n.nspname in ('core','company','research','crm','signals','engage','content','analytics','integrations','billing','ops') loop
    execute format('alter table %I.%I no force row level security', r.nspname, r.relname);
  end loop;
end $$;
