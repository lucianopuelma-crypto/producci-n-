-- =============================================================
--  ACTUALIZACIÓN v2: máquinas C2 y M + director que ve todo
--  Se puede ejecutar más de una vez sin problema.
-- =============================================================

-- 1) Directores: los correos de esta tabla ven y corrigen todo
create table if not exists public.directores (email text primary key);
alter table public.directores enable row level security;
insert into public.directores (email) values ('andres.larawilsons@gmail.com') on conflict do nothing;

create or replace function public.es_director() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.directores
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
grant execute on function public.es_director() to authenticated;

-- 2) Registro diario (cajas B/C/D y papel recuperado): guardar quién lo hizo
alter table public.registros add column if not exists autor_email text default (auth.jwt() ->> 'email');
update public.registros r set autor_email = u.email from auth.users u
  where u.id = r.user_id and r.autor_email is null;

drop policy if exists "leer propios"      on public.registros;
drop policy if exists "crear propios"     on public.registros;
drop policy if exists "editar propios"    on public.registros;
drop policy if exists "eliminar propios"  on public.registros;
drop policy if exists "registros leer"    on public.registros;
drop policy if exists "registros crear"   on public.registros;
drop policy if exists "registros editar"  on public.registros;
drop policy if exists "registros borrar"  on public.registros;

create policy "registros leer"   on public.registros for select using (auth.uid() = user_id or public.es_director());
create policy "registros crear"  on public.registros for insert with check (auth.uid() = user_id);
create policy "registros editar" on public.registros for update using (auth.uid() = user_id or public.es_director()) with check (auth.uid() = user_id or public.es_director());
create policy "registros borrar" on public.registros for delete using (auth.uid() = user_id or public.es_director());

-- 3) Pallets de cada máquina (un registro por pallet terminado o incompleto)
create table if not exists public.pallets (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  autor_email text default (auth.jwt() ->> 'email'),
  maquina     text not null check (length(maquina) between 1 and 20),
  unidades    integer not null check (unidades > 0 and unidades <= 10000),
  completo    boolean not null default true,
  fecha       date not null default ((now() at time zone 'America/Santiago')::date),
  creado      timestamptz not null default now()
);
create index if not exists pallets_fecha_idx on public.pallets (fecha);
alter table public.pallets enable row level security;

drop policy if exists "pallets leer"   on public.pallets;
drop policy if exists "pallets crear"  on public.pallets;
drop policy if exists "pallets editar" on public.pallets;
drop policy if exists "pallets borrar" on public.pallets;

-- Cada trabajador ve lo suyo; el director ve todo
create policy "pallets leer"  on public.pallets for select using (auth.uid() = user_id or public.es_director());
create policy "pallets crear" on public.pallets for insert with check (auth.uid() = user_id);
-- El trabajador corrige/borra lo suyo solo el mismo día; el director siempre
create policy "pallets editar" on public.pallets for update
  using (public.es_director() or (auth.uid() = user_id and (creado at time zone 'America/Santiago')::date = (now() at time zone 'America/Santiago')::date))
  with check (public.es_director() or auth.uid() = user_id);
create policy "pallets borrar" on public.pallets for delete
  using (public.es_director() or (auth.uid() = user_id and (creado at time zone 'America/Santiago')::date = (now() at time zone 'America/Santiago')::date));

-- 4) Permisos de acceso para usuarios con sesión iniciada
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.registros to authenticated;
grant select, insert, update, delete on table public.pallets to authenticated;
