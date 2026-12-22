-- ACTUALIZACIÓN v4: accesos y roles, ficha del personal, calendario,
-- pedidos por máquina, asignaciones escritas a mano. Se puede ejecutar más de una vez.

-- 1) Ficha del personal y vínculo con su cuenta (por correo)
alter table public.personal add column if not exists email text;
alter table public.personal add column if not exists cargo text;
alter table public.personal add column if not exists telefono text;
alter table public.personal add column if not exists turno text;
alter table public.personal add column if not exists fecha_ingreso date;
alter table public.personal add column if not exists notas text;
create unique index if not exists personal_email_idx on public.personal (lower(email)) where email is not null;

-- 2) Accesos: quién puede entrar y con qué rol
create table if not exists public.accesos (
  email  text primary key,
  rol    text not null default 'trabajador' check (rol in ('trabajador','supervisor','director')),
  activo boolean not null default true,
  creado timestamptz not null default now()
);
alter table public.accesos enable row level security;
insert into public.accesos (email, rol) select lower(email), 'director' from public.directores on conflict (email) do update set rol = 'director', activo = true;
insert into public.accesos (email, rol) select lower(email), 'supervisor' from public.supervisores on conflict (email) do nothing;
insert into public.accesos (email, rol) select lower(email), 'trabajador' from auth.users where email is not null on conflict (email) do nothing;

create or replace function public.mi_rol() returns text language sql stable security definer set search_path = public as $$
  select rol from public.accesos where email = lower(coalesce(auth.jwt() ->> 'email', '')) and activo;
$$;
create or replace function public.autorizado() returns boolean language sql stable security definer set search_path = public as $$
  select public.mi_rol() is not null;
$$;
create or replace function public.es_director() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol() = 'director', false);
$$;
create or replace function public.puede_itinerario() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol() in ('director', 'supervisor'), false);
$$;
grant execute on function public.mi_rol(), public.autorizado(), public.es_director(), public.puede_itinerario() to authenticated;

drop policy if exists "accesos leer" on public.accesos;
drop policy if exists "accesos crear" on public.accesos;
drop policy if exists "accesos editar" on public.accesos;
drop policy if exists "accesos borrar" on public.accesos;
create policy "accesos leer"   on public.accesos for select using (email = lower(coalesce(auth.jwt() ->> 'email', '')) or public.es_director());
create policy "accesos crear"  on public.accesos for insert with check (public.es_director());
create policy "accesos editar" on public.accesos for update using (public.es_director()) with check (public.es_director());
create policy "accesos borrar" on public.accesos for delete using (public.es_director());
grant select, insert, update, delete on table public.accesos to authenticated;

-- 3) Pedidos (órdenes de producción) por máquina
create table if not exists public.ordenes (
  id           bigint generated always as identity primary key,
  maquina      text not null,
  pedido       text not null check (length(trim(pedido)) between 1 and 40),
  tipo_papel   text,
  medida       text,
  iniciado     timestamptz not null default now(),
  iniciado_por text default (auth.jwt() ->> 'email'),
  terminado    timestamptz
);
create unique index if not exists ordenes_activa_idx on public.ordenes (maquina) where terminado is null;
alter table public.ordenes enable row level security;
drop policy if exists "ordenes leer" on public.ordenes;
drop policy if exists "ordenes crear" on public.ordenes;
drop policy if exists "ordenes editar" on public.ordenes;
drop policy if exists "ordenes borrar" on public.ordenes;
create policy "ordenes leer"   on public.ordenes for select using (public.autorizado());
create policy "ordenes crear"  on public.ordenes for insert with check (public.autorizado());
create policy "ordenes editar" on public.ordenes for update using (public.autorizado()) with check (public.autorizado());
create policy "ordenes borrar" on public.ordenes for delete using (public.es_director());
grant select, insert, update, delete on table public.ordenes to authenticated;

alter table public.pallets add column if not exists orden_id bigint references public.ordenes(id) on delete set null;
alter table public.pallets add column if not exists pedido text;
alter table public.pallets add column if not exists tipo_papel text;
alter table public.pallets add column if not exists medida text;

-- 4) Calendario: fechas importantes (los feriados de Chile los calcula la app)
create table if not exists public.fechas (
  id         bigint generated always as identity primary key,
  fecha      date not null,
  tipo       text not null default 'Otro',
  titulo     text not null check (length(trim(titulo)) between 1 and 80),
  notas      text,
  creado_por text default (auth.jwt() ->> 'email'),
  creado     timestamptz not null default now()
);
create index if not exists fechas_fecha_idx on public.fechas (fecha);
alter table public.fechas enable row level security;
drop policy if exists "fechas leer" on public.fechas;
drop policy if exists "fechas crear" on public.fechas;
drop policy if exists "fechas editar" on public.fechas;
drop policy if exists "fechas borrar" on public.fechas;
create policy "fechas leer"   on public.fechas for select using (public.autorizado());
create policy "fechas crear"  on public.fechas for insert with check (public.puede_itinerario());
create policy "fechas editar" on public.fechas for update using (public.puede_itinerario()) with check (public.puede_itinerario());
create policy "fechas borrar" on public.fechas for delete using (public.puede_itinerario());
grant select, insert, update, delete on table public.fechas to authenticated;

-- 5) Asignaciones escritas a mano (sin estar en la lista)
alter table public.itinerario add column if not exists texto text;
alter table public.itinerario alter column tarea_id drop not null;
insert into public.tareas (nombre, color, orden) values
  ('Licencia', '#b8b8b8', 19), ('Vacaciones', '#9fd3f0', 20), ('Día libre', '#cfcfcf', 21), ('Salida anticipada', '#f0b58a', 22)
on conflict (nombre) do nothing;

-- 6) Solo usuarios con acceso activo ven o escriben datos
drop policy if exists "registros leer" on public.registros;
drop policy if exists "registros crear" on public.registros;
drop policy if exists "registros editar" on public.registros;
drop policy if exists "registros borrar" on public.registros;
create policy "registros leer"   on public.registros for select using (public.autorizado() and (auth.uid() = user_id or public.es_director()));
create policy "registros crear"  on public.registros for insert with check (public.autorizado() and auth.uid() = user_id);
create policy "registros editar" on public.registros for update using (public.autorizado() and (auth.uid() = user_id or public.es_director())) with check (public.autorizado() and (auth.uid() = user_id or public.es_director()));
create policy "registros borrar" on public.registros for delete using (public.autorizado() and (auth.uid() = user_id or public.es_director()));

drop policy if exists "pallets leer" on public.pallets;
drop policy if exists "pallets crear" on public.pallets;
drop policy if exists "pallets editar" on public.pallets;
drop policy if exists "pallets borrar" on public.pallets;
create policy "pallets leer"  on public.pallets for select using (public.autorizado() and (auth.uid() = user_id or public.es_director()));
create policy "pallets crear" on public.pallets for insert with check (public.autorizado() and auth.uid() = user_id);
create policy "pallets editar" on public.pallets for update
  using (public.es_director() or (public.autorizado() and auth.uid() = user_id and (creado at time zone 'America/Santiago')::date = (now() at time zone 'America/Santiago')::date))
  with check (public.es_director() or (public.autorizado() and auth.uid() = user_id));
create policy "pallets borrar" on public.pallets for delete
  using (public.es_director() or (public.autorizado() and auth.uid() = user_id and (creado at time zone 'America/Santiago')::date = (now() at time zone 'America/Santiago')::date));

drop policy if exists "perfiles leer" on public.perfiles;
drop policy if exists "perfiles crear" on public.perfiles;
drop policy if exists "perfiles editar" on public.perfiles;
create policy "perfiles leer"   on public.perfiles for select using (auth.uid() = user_id or public.es_director());
create policy "perfiles crear"  on public.perfiles for insert with check (public.autorizado() and auth.uid() = user_id);
create policy "perfiles editar" on public.perfiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "personal leer" on public.personal;
drop policy if exists "tareas leer" on public.tareas;
drop policy if exists "itinerario leer" on public.itinerario;
create policy "personal leer"   on public.personal for select using (public.autorizado());
create policy "tareas leer"     on public.tareas for select using (public.autorizado());
create policy "itinerario leer" on public.itinerario for select using (public.autorizado());

-- 7) Vincular las cuentas que ya existen con su nombre en el personal
update public.personal set email = 'andres.larawilsons@gmail.com' where nombre = 'Andres Lara' and email is null and not exists (select 1 from public.personal where lower(email) = 'andres.larawilsons@gmail.com');
update public.personal set email = 'lucianopuelma@gmail.com' where nombre = 'Luciano Puelma' and email is null and not exists (select 1 from public.personal where lower(email) = 'lucianopuelma@gmail.com');
