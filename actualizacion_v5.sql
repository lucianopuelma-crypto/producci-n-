-- =============================================================
-- Actualización v5: solo el director corrige pedidos y pallets
-- Ejecutar UNA vez en Supabase > SQL Editor (todo de una vez).
-- =============================================================

-- 1) Pallets: solo el director puede editar (cantidad, pedido, etc.)
drop policy if exists "pallets editar" on public.pallets;
create policy "pallets editar" on public.pallets for update
  using (public.es_director())
  with check (public.es_director());

-- 2) Pedidos: cualquier operario sigue pudiendo terminar o cambiar de pedido
--    (cambia solo "terminado"), pero no puede cambiar código, papel, medida,
--    máquina ni fecha de inicio. Eso queda reservado al director.
create or replace function public.proteger_orden()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.es_director() and (
       new.pedido     is distinct from old.pedido or
       new.tipo_papel is distinct from old.tipo_papel or
       new.medida     is distinct from old.medida or
       new.maquina    is distinct from old.maquina or
       new.iniciado   is distinct from old.iniciado) then
    raise exception 'Solo el director puede corregir los datos del pedido';
  end if;
  return new;
end;
$$;

drop trigger if exists proteger_orden on public.ordenes;
create trigger proteger_orden
  before update on public.ordenes
  for each row execute function public.proteger_orden();
