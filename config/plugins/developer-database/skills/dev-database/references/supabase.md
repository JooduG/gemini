# Supabase Cold Storage & Security Reference

## 1. `development_logs` Schema & Queries

```sql
create table if not exists public.development_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamp with time zone default now() not null,
  session_id text not null,
  task_slug text not null,
  content text not null,
  metadata jsonb default '{}'::jsonb not null
);

create index if not exists idx_development_logs_task_slug on public.development_logs(task_slug);
create index if not exists idx_development_logs_created_at on public.development_logs(created_at desc);
create index if not exists idx_development_logs_project on public.development_logs((metadata->>'project'));
```

- **Explicit Projections**: `search_archive` selects `id,created_at,session_id,task_slug,content,metadata` (never `SELECT *`), filters by `task_slug`, `metadata->>project`, and optional `or=(content.ilike.*q*,task_slug.ilike.*q*)`, and clamps `limit` to `1..100`.
- **Write Header**: `archive` sends `Prefer: return=minimal`.

## 2. Opaque API Keys (`sb_publishable_*` / `sb_secret_*`)

New-format Supabase keys (`sb_publishable_*`, `sb_secret_*`) are opaque tokens, not JWTs:

- Send them on the `apikey` header only.
- Omit `Authorization: Bearer` when using `sb_*` keys (PostgREST / `pg_net` reject `Bearer sb_*`). Reserve `Authorization: Bearer` for signed-in user JWTs or legacy JWT keys.
- Never expose `service_role` / `sb_secret_*` keys in client bundles.

## 3. Row-Level Security (RLS) Invariants

- Enable RLS on every table in exposed schemas (`public`).
- Replace deprecated `auth.role()` with `TO authenticated` / `TO anon` clauses and wrap `(select auth.uid())` so Postgres caches the initPlan.
- Always pair `UPDATE` policies (`USING` + `WITH CHECK`) with a matching `SELECT` policy; without `SELECT`, updates silently match 0 rows.
- Store authorization roles/tiers in `app_metadata`, never client-editable `user_metadata`.
