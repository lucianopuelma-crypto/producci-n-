-- =============================================================
--  Base de datos para "Control de producción"
--  Pega TODO este texto en Supabase → SQL Editor → New query → Run
-- =============================================================

create table if not exists public.registros (
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha          date not null,
  b              integer not null default 0 check (b >= 0),   -- cajas B (50 m² c/u)
  c              integer not null default 0 check (c >= 0),   -- cajas C (80 m² c/u)
  d              integer not null default 0 check (d >= 0),   -- cajas D (90 m² c/u: 3 rollos × 30)
  rb             double precision not null default 0 check (rb >= 0),  -- rollos recuperados B (10 m²)
  rc             double precision not null default 0 check (rc >= 0),  -- rollos recuperados C (20 m²)
  rd             double precision not null default 0 check (rd >= 0),  -- rollos recuperados D (30 m²)
  ro             double precision not null default 0 check (ro >= 0),  -- otros m² recuperados
  produccion_m2  double precision not null default 0,
  recuperado_m2  double precision not null default 0,
  actualizado    timestamptz not null default now(),
  primary key (user_id, fecha)          -- un solo registro por fecha (no hay duplicados)
);

-- Seguridad: cada usuario solo ve y modifica SUS registros
alter table public.registros enable row level security;

drop policy if exists "leer propios"      on public.registros;
drop policy if exists "crear propios"     on public.registros;
drop policy if exists "editar propios"    on public.registros;
drop policy if exists "eliminar propios"  on public.registros;

create policy "leer propios"     on public.registros for select using (auth.uid() = user_id);
create policy "crear propios"    on public.registros for insert with check (auth.uid() = user_id);
create policy "editar propios"   on public.registros for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "eliminar propios" on public.registros for delete using (auth.uid() = user_id);
