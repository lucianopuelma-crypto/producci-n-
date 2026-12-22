-- ACTUALIZACIÓN v3: nombres de trabajadores + itinerario diario
create table if not exists public.perfiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  email text default (auth.jwt() ->> 'email'),
  nombre text not null check (length(trim(nombre)) between 2 and 60),
  actualizado timestamptz not null default now()
);
alter table public.perfiles enable row level security;
drop policy if exists "perfiles leer" on public.perfiles;
drop policy if exists "perfiles crear" on public.perfiles;
drop policy if exists "perfiles editar" on public.perfiles;
create policy "perfiles leer" on public.perfiles for select using (auth.uid() = user_id or public.es_director());
create policy "perfiles crear" on public.perfiles for insert with check (auth.uid() = user_id);
create policy "perfiles editar" on public.perfiles for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
grant select, insert, update on table public.perfiles to authenticated;
alter table public.pallets add column if not exists autor_nombre text;
alter table public.registros add column if not exists autor_nombre text;

-- Supervisores (además del director) pueden editar el itinerario
create table if not exists public.supervisores (email text primary key);
alter table public.supervisores enable row level security;
create or replace function public.puede_itinerario() returns boolean language sql stable security definer set search_path = public as $$ select public.es_director() or exists (select 1 from public.supervisores where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))); $$;
grant execute on function public.puede_itinerario() to authenticated;

create table if not exists public.personal (id bigint generated always as identity primary key, nombre text not null unique, orden integer not null default 0, activo boolean not null default true);
create table if not exists public.tareas (id bigint generated always as identity primary key, nombre text not null unique, color text not null default '#e3e3e3', orden integer not null default 0, activo boolean not null default true);
create table if not exists public.itinerario (fecha date not null, personal_id bigint not null references public.personal(id) on delete cascade, bloque smallint not null check (bloque between 0 and 4), tarea_id bigint references public.tareas(id) on delete set null, actualizado timestamptz not null default now(), primary key (fecha, personal_id, bloque));
alter table public.personal enable row level security;
alter table public.tareas enable row level security;
alter table public.itinerario enable row level security;
drop policy if exists "personal leer" on public.personal;
create policy "personal leer" on public.personal for select using (true);
drop policy if exists "personal crear" on public.personal;
create policy "personal crear" on public.personal for insert with check (public.puede_itinerario());
drop policy if exists "personal editar" on public.personal;
create policy "personal editar" on public.personal for update using (public.puede_itinerario()) with check (public.puede_itinerario());
drop policy if exists "personal borrar" on public.personal;
create policy "personal borrar" on public.personal for delete using (public.puede_itinerario());
drop policy if exists "tareas leer" on public.tareas;
create policy "tareas leer" on public.tareas for select using (true);
drop policy if exists "tareas crear" on public.tareas;
create policy "tareas crear" on public.tareas for insert with check (public.puede_itinerario());
drop policy if exists "tareas editar" on public.tareas;
create policy "tareas editar" on public.tareas for update using (public.puede_itinerario()) with check (public.puede_itinerario());
drop policy if exists "tareas borrar" on public.tareas;
create policy "tareas borrar" on public.tareas for delete using (public.puede_itinerario());
drop policy if exists "itinerario leer" on public.itinerario;
create policy "itinerario leer" on public.itinerario for select using (true);
drop policy if exists "itinerario crear" on public.itinerario;
create policy "itinerario crear" on public.itinerario for insert with check (public.puede_itinerario());
drop policy if exists "itinerario editar" on public.itinerario;
create policy "itinerario editar" on public.itinerario for update using (public.puede_itinerario()) with check (public.puede_itinerario());
drop policy if exists "itinerario borrar" on public.itinerario;
create policy "itinerario borrar" on public.itinerario for delete using (public.puede_itinerario());
grant select, insert, update, delete on table public.personal, public.tareas, public.itinerario to authenticated;

-- Datos iniciales (de la planilla en papel)
insert into public.personal (nombre, orden) values
('Christopher Palavicino',1),
('Abner Galeno',2),
('Jaison Vaccaro',3),
('Martin Santander',4),
('Kevin Figueroa',5),
('Victor Ithal',6),
('Angellson Oliveros',7),
('Carlos Barra',8),
('Leonardo Aguilera',9),
('Alexis Rios',10),
('Rinaldo Leal',11),
('Christian Palavicino',12),
('Andres Lara',13),
('Luciano Puelma',14),
('Samuel Tobar',15),
('Cesar Barrera',16),
('Rey Alfaro',17),
('Clyde Robles',18),
('Ignacio Acevedo',19),
('Carlos Aros',20),
('Hugo Corona',21),
('Alex Estay',22),
('Oscar Figueroa',23),
('Maribel Arrieche',24),
('Jonathan Huertos',25)
on conflict (nombre) do nothing;
insert into public.tareas (nombre, color, orden) values
('Flexo OP','#d98ad8',1),
('Flexo apoyo','#d98ad8',2),
('Emerson apoyo','#5fbfc4',3),
('Emerson ope','#5fbfc4',4),
('Emerson corte','#5fbfc4',5),
('Emerson empaque','#5fbfc4',6),
('Recuperación pasta','#6dab5c',7),
('C2 corte','#f4df4c',8),
('C2 empaque','#f4df4c',9),
('Calandra 1 / Etiquetas','#e3e3e3',10),
('HSEQ','#86aee6',11),
('Calidad','#86aee6',12),
('Producción','#86aee6',13),
('Permiso','#86aee6',14),
('Bodega','#f3cbb7',15),
('Mantención','#bfe3ab',16),
('Guardia','#c4473b',17),
('Almuerzo','#ffffff',18)
on conflict (nombre) do nothing;
insert into public.itinerario (fecha, personal_id, bloque, tarea_id)
select (now() at time zone 'America/Santiago')::date, p.id, (x.i - 1)::smallint, t.id
from (values
('Christopher Palavicino','Flexo OP','Almuerzo','Almuerzo','Flexo OP','Flexo OP'),
('Abner Galeno','Flexo apoyo','Almuerzo','Almuerzo','Flexo apoyo','Flexo apoyo'),
('Jaison Vaccaro','Emerson apoyo','Almuerzo','Almuerzo','Emerson apoyo','Emerson apoyo'),
('Martin Santander','Emerson ope','Almuerzo','Almuerzo','Emerson ope','Emerson ope'),
('Kevin Figueroa','Emerson corte','Almuerzo','Almuerzo','Emerson corte','Emerson corte'),
('Victor Ithal','Emerson empaque','Almuerzo','Almuerzo','Emerson empaque','Emerson empaque'),
('Angellson Oliveros','Recuperación pasta','Almuerzo','Almuerzo','Recuperación pasta','Recuperación pasta'),
('Carlos Barra','C2 corte','Almuerzo','Almuerzo','C2 corte','C2 corte'),
('Leonardo Aguilera','Calandra 1 / Etiquetas','Almuerzo','Almuerzo','Calandra 1 / Etiquetas','Calandra 1 / Etiquetas'),
('Alexis Rios','HSEQ','Almuerzo','Almuerzo','HSEQ','HSEQ'),
('Rinaldo Leal','Calidad','Almuerzo','Almuerzo','Calidad','Calidad'),
('Christian Palavicino','Producción','Almuerzo','Almuerzo','Producción','Producción'),
('Andres Lara','C2 empaque','Almuerzo','Almuerzo','C2 empaque','C2 empaque'),
('Luciano Puelma','HSEQ','Almuerzo','Almuerzo','HSEQ','HSEQ'),
('Samuel Tobar','Permiso','Permiso','Permiso','Permiso','Permiso'),
('Cesar Barrera','Bodega','Almuerzo','Bodega','Bodega','Bodega'),
('Rey Alfaro','Bodega','Almuerzo','Bodega','Bodega','Bodega'),
('Clyde Robles','Bodega','Almuerzo','Bodega','Bodega','Bodega'),
('Ignacio Acevedo','Bodega','Almuerzo','Bodega','Bodega','Bodega'),
('Carlos Aros','Bodega','Almuerzo','Bodega','Bodega','Bodega'),
('Hugo Corona','Bodega','Almuerzo','Bodega','Bodega','Bodega'),
('Alex Estay','Mantención','Almuerzo','Mantención','Mantención','Mantención'),
('Oscar Figueroa','Guardia','Guardia','Guardia','Guardia','Guardia'),
('Maribel Arrieche','Guardia','Guardia','Guardia','Guardia','Guardia'),
('Jonathan Huertos','Guardia','Guardia','Guardia','Guardia','Guardia')
) v(n, a, b, c, d, e)
join public.personal p on p.nombre = v.n
cross join lateral unnest(array[v.a, v.b, v.c, v.d, v.e]) with ordinality as x(tn, i)
join public.tareas t on t.nombre = x.tn
on conflict do nothing;
