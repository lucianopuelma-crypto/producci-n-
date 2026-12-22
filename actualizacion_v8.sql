-- =============================================================
-- Actualización v8: bodega virtual (despachos y registro de cambios)
-- Ejecutar UNA vez en Supabase > SQL Editor.
-- =============================================================

-- Despacho: un camión o una salida de bodega, ligado a un pedido
create table if not exists public.despachos (
  id            bigint generated always as identity primary key,
  fecha         date not null default current_date,
  orden_id      bigint not null references public.ordenes(id) on delete restrict,
  cliente       text default 'Stock',
  camion        text check (camion is null or length(camion) <= 60),
  creado        timestamptz not null default now(),
  creado_por    uuid not null default auth.uid() references auth.users(id),
  creado_email  text default (auth.jwt() ->> 'email')
);

-- Líneas del despacho: por pallet o por cantidad; un camión puede mezclar C2 (cajas) y M (bobinas)
create table if not exists public.despacho_lineas (
  id            bigint generated always as identity primary key,
  despacho_id   bigint not null references public.despachos(id) on delete cascade,
  orden_id      bigint not null references public.ordenes(id) on delete restrict,
  maquina       text not null check (maquina in ('C2','M')),
  modo          text not null check (modo in ('pallet','cantidad')),
  pallet_id     bigint references public.pallets(id) on delete set null,
  unidades      integer not null check (unidades > 0 and unidades <= 100000),
  m2            numeric(12,2) not null default 0 check (m2 >= 0)
);

-- Registro de cambios (quién hizo qué y cuándo)
create table if not exists public.auditoria (
  id        bigint generated always as identity primary key,
  creado    timestamptz not null default now(),
  usuario   uuid default auth.uid(),
  email     text default (auth.jwt() ->> 'email'),
  tabla     text not null,
  registro  text,
  accion    text not null,
  detalle   jsonb
);

alter table public.despachos enable row level security;
alter table public.despacho_lineas enable row level security;
alter table public.auditoria enable row level security;

drop policy if exists "despachos leer" on public.despachos;
drop policy if exists "despachos crear" on public.despachos;
drop policy if exists "despachos borrar" on public.despachos;
drop policy if exists "lineas leer" on public.despacho_lineas;
drop policy if exists "lineas crear" on public.despacho_lineas;
drop policy if exists "lineas borrar" on public.despacho_lineas;
drop policy if exists "auditoria leer" on public.auditoria;
drop policy if exists "auditoria crear" on public.auditoria;

-- Leer: director y supervisor (el stock y las líneas los ven ellos)
create policy "despachos leer" on public.despachos for select to authenticated using (public.puede_itinerario());
-- Registrar: director y supervisor
create policy "despachos crear" on public.despachos for insert to authenticated
  with check (public.puede_itinerario() and creado_por = auth.uid());
-- Borrar un despacho: director y supervisor
create policy "despachos borrar" on public.despachos for delete to authenticated using (public.puede_itinerario());

create policy "lineas leer" on public.despacho_lineas for select to authenticated using (public.puede_itinerario());
create policy "lineas crear" on public.despacho_lineas for insert to authenticated
  with check (public.puede_itinerario());
create policy "lineas borrar" on public.despacho_lineas for delete to authenticated using (public.puede_itinerario());

-- Auditoría: solo el director la ve; todos los autorizados pueden dejar registro
create policy "auditoria leer" on public.auditoria for select to authenticated using (public.es_director());
create policy "auditoria crear" on public.auditoria for insert to authenticated
  with check (public.autorizado() and usuario = auth.uid());

grant select, insert, delete on public.despachos to authenticated;
grant select, insert, delete on public.despacho_lineas to authenticated;
grant select, insert on public.auditoria to authenticated;
grant usage, select on all sequences in schema public to authenticated;
