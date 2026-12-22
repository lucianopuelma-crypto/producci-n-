-- =============================================================
-- Actualización v9: finalizar y reanudar día de la Calandra 2
--   + supervisor puede generar vales de ingreso
-- Ejecutar UNA vez en Supabase > SQL Editor.
-- =============================================================

-- Cierre del día: una fila por día y máquina (hoy solo C2)
create table if not exists public.cierres_dia (
  id             bigint generated always as identity primary key,
  fecha          date not null,
  maquina        text not null check (maquina in ('C2')),
  cerrado_por    uuid not null default auth.uid() references auth.users(id),
  cerrado_email  text default (auth.jwt() ->> 'email'),
  creado         timestamptz not null default now(),
  unique (fecha, maquina)
);

alter table public.cierres_dia enable row level security;

drop policy if exists "cierres leer" on public.cierres_dia;
drop policy if exists "cierres crear" on public.cierres_dia;
drop policy if exists "cierres borrar" on public.cierres_dia;

-- Leer: cualquier usuario autorizado (el trabajador necesita saber si el día está cerrado)
create policy "cierres leer" on public.cierres_dia for select to authenticated using (public.autorizado());
-- Finalizar día: director y supervisor
create policy "cierres crear" on public.cierres_dia for insert to authenticated
  with check (public.puede_itinerario() and cerrado_por = auth.uid());
-- Reanudar día: director y supervisor
create policy "cierres borrar" on public.cierres_dia for delete to authenticated using (public.puede_itinerario());

grant select, insert, delete on public.cierres_dia to authenticated;

-- Vales de ingreso: ahora también puede generarlos el supervisor (antes solo el director)
drop policy if exists "vales crear" on public.vales;
create policy "vales crear" on public.vales for insert with check (public.puede_itinerario() and creado_por = auth.uid());
