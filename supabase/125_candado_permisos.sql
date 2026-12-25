-- Candado de permisos: deja escribir a las personas SOLO lo que las migraciones permiten.
-- En la base de pruebas todo estaba abierto (cualquiera podía llamar a crear un bono o hacerse admin).
-- Pegar entero en Supabase > SQL Editor y pulsar Run. Se puede repetir. No toca datos.

-- 1. Nadie escribe en las tablas saltándose el servidor...
revoke insert, update, delete, truncate on all tables in schema public from public, anon, authenticated;
alter default privileges in schema public revoke insert, update, delete, truncate on tables from anon, authenticated;

-- ...salvo estas excepciones que ya existían.
do $$ begin
  if to_regclass('public.profiles') is not null then execute 'grant update ( nombre, apellidos, telefono, dni, fecha_nacimiento, contacto_emergencia_nombre, contacto_emergencia_telefono, idioma ) on public.profiles to authenticated'; end if;
  if to_regclass('public.consentimientos') is not null then execute 'grant insert on public.consentimientos to authenticated'; end if;
  if to_regclass('public.profiles') is not null then execute 'grant update (mostrar_foto, avisar_cumple, avisos_reserva, avisos_bono) on public.profiles to authenticated'; end if;
  if to_regclass('public.medidas') is not null then execute 'grant insert, update, delete on public.medidas to authenticated'; end if;
  if to_regclass('public.profiles') is not null then execute 'grant update (sexo) on public.profiles to authenticated'; end if;
  if to_regclass('public.dias_entreno') is not null then execute 'grant insert, update on public.dias_entreno to authenticated'; end if;
  if to_regclass('public.intentos_examen') is not null then execute 'grant insert on public.intentos_examen to authenticated'; end if;
  if to_regclass('public.profiles') is not null then execute 'grant update ( admin_avisa_reserva, admin_avisa_cancelacion, admin_avisa_minimo, admin_avisa_regalos, admin_avisa_borrado ) on public.profiles to authenticated'; end if;
  if to_regclass('public.profiles') is not null then execute 'grant update (mostrar_apellido) on public.profiles to authenticated'; end if;
  if to_regclass('public.profiles') is not null then execute 'grant update ( avisos_reserva, avisos_recordatorio, avisos_bono, avisos_novedades, avisos_cancelacion, avisos_bono_clases, avisos_inactividad, avisos_cumpleanos ) on public.profiles to authenticated'; end if;
  if to_regclass('public.profiles') is not null then execute 'grant update (admin_avisa_caducan) on public.profiles to authenticated'; end if;
  if to_regclass('public.profiles') is not null then execute 'grant update (dia_inicio_semana) on public.profiles to authenticated'; end if;
end $$;

-- 2. Las funciones internas solo las puede llamar el servidor.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as firma, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('activar_siguiente', 'agregar_item', 'agregar_serie', 'agregar_sesion', 'ajustar_bono', 'ajuste_numero', 'anular_bono', 'anular_pago', 'aplicar_plantilla', 'avanzar_espera', 'cambiar_bono', 'cancelar_clase', 'cancelar_reserva', 'cancelar_sin_minimo', 'cobrar_pago', 'crear_bono', 'crear_clases_rango', 'cuota_vencida', 'descartar_entreno', 'despublicar_rutina', 'devolver_clase_a_bono', 'devolver_reserva_cancelada', 'duplicar_rutina', 'ejercicio_visible', 'emitir_factura', 'enviar_chat_programados', 'es_bono_gratis', 'finalizar_entreno', 'generar_clases', 'guardar_programa', 'guardar_relaciones_ejercicio', 'guardar_serie', 'iniciar_entreno', 'marcar_pagado', 'margen_cuotas', 'material_visible', 'normalizar_grupos', 'pausar_bonos_con_cuota_vencida', 'progreso_calculo', 'prueba_gastada', 'publicar_rutina', 'quitar_item', 'quitar_serie', 'quitar_tarifa', 'recalcular_tipo_cuenta', 'refrescar_bonos', 'registrar_clase_hecha', 'registrar_visita_lead', 'reordenar_items', 'reordenar_sesiones', 'reservar_clase', 'reservar_fijas', 'reservar_propia', 'rutina_visible', 'salir_lista_espera', 'separar_item', 'sesion_visible', 'tiene_plan_online', 'unir_con_anterior', 'unirse_lista_espera')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.firma);
    execute format('grant execute on function %s to service_role', f.firma);
    if f.proname in ('asistencia_usuario', 'biblioteca_abierta', 'clases_proximas', 'clases_proximas_como', 'cumpleanos_hoy', 'ejercicio_visible', 'estadisticas', 'material_visible', 'mi_plan_online', 'mi_progreso', 'mi_prueba_gastada', 'progreso_alumno', 'resumen_perfil', 'resumen_usuarios', 'rutina_visible', 'sesion_visible', 'ultima_vez') then execute format('grant execute on function %s to authenticated', f.firma); end if;
  end loop;
end $$;

-- 3. Segundo cerrojo: aunque alguien vuelva a abrir permisos, nadie puede cambiarse el rol, el correo, etc.
create or replace function public.proteger_perfil()
returns trigger language plpgsql set search_path = public as $$
declare libres text[] := array['actualizado_en', 'admin_avisa_borrado', 'admin_avisa_caducan', 'admin_avisa_cancelacion', 'admin_avisa_minimo', 'admin_avisa_regalos', 'admin_avisa_reserva', 'apellidos', 'avisar_cumple', 'avisos_bono', 'avisos_bono_clases', 'avisos_cancelacion', 'avisos_cumpleanos', 'avisos_inactividad', 'avisos_novedades', 'avisos_recordatorio', 'avisos_reserva', 'contacto_emergencia_nombre', 'contacto_emergencia_telefono', 'datos_completos', 'dia_inicio_semana', 'dni', 'fecha_nacimiento', 'idioma', 'mostrar_apellido', 'mostrar_foto', 'nombre', 'sexo', 'telefono'];
begin
  if current_user in ('anon', 'authenticated') and (to_jsonb(new) - libres) is distinct from (to_jsonb(old) - libres) then
    raise exception 'No puedes cambiar ese dato';
  end if;
  return new;
end; $$;
drop trigger if exists proteger_perfil on public.profiles;
create trigger proteger_perfil before update on public.profiles for each row execute function public.proteger_perfil();

notify pgrst, 'reload schema';
