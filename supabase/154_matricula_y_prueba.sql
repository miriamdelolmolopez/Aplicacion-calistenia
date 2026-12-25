-- 154 · Matrícula y prueba gratis en las ofertas.
alter table public.ofertas add column if not exists matricula_centimos int not null default 0 check (matricula_centimos >= 0);
alter table public.ofertas add column if not exists matricula_concepto text;
alter table public.ofertas add column if not exists prueba_dias int not null default 0 check (prueba_dias between 0 and 365);
alter table public.pagos add column if not exists es_matricula boolean not null default false;

-- Tras crear la tarifa de una oferta: la prueba retrasa las cuotas (y ya se puede usar) y la matrícula es un pago aparte.
create or replace function public.aplicar_extras(p_bono uuid, p_matricula int, p_concepto text, p_dias int)
returns void language plpgsql security definer set search_path = public as $$
declare
  b record; forma text;
  hoy date := (now() at time zone 'Europe/Madrid')::date;
begin
  select * into b from public.bonos where id = p_bono for update;
  if not found then raise exception 'Tarifa no encontrada'; end if;
  if p_dias > 0 then
    update public.pagos set vence_en = ((hoy + p_dias) + make_interval(months => coalesce(cuota_n, 1) - 1))::date
    where bono_id = p_bono and estado = 'pendiente' and not es_matricula;
    if b.estado = 'en_cola' and not exists (select 1 from public.bonos where user_id = b.user_id and servicio = b.servicio and estado = 'activo') then
      update public.bonos set estado = 'activo', activo_desde = now(), caduca_en = now() + make_interval(days => b.validez_dias + p_dias) where id = p_bono;
      insert into public.movimientos_bono (bono_id, tipo, nota) values (p_bono, 'activacion', 'Empieza la prueba gratis');
    elsif b.estado = 'activo' and b.caduca_en is not null then
      update public.bonos set caduca_en = caduca_en + make_interval(days => p_dias) where id = p_bono;
    end if;
  end if;
  if p_matricula > 0 then
    select metodo into forma from public.pagos where bono_id = p_bono limit 1;
    insert into public.pagos (user_id, bono_id, importe_centimos, importe_original_centimos, descuento_centimos, metodo, estado, nota, vence_en, es_matricula)
    values (b.user_id, p_bono, p_matricula, p_matricula, 0, coalesce(forma, 'transferencia'), 'pendiente', coalesce(nullif(p_concepto, ''), 'Matrícula'), hoy, true);
  end if;
  perform public.refrescar_bonos(b.user_id);
end; $$;
revoke all on function public.aplicar_extras(uuid, int, text, int) from public, anon, authenticated;
grant execute on function public.aplicar_extras(uuid, int, text, int) to service_role;
notify pgrst, 'reload schema';
