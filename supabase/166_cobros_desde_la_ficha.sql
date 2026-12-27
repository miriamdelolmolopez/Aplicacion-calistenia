-- 166 · Enlaces de pago y suscripciones puestos desde la ficha de un cliente (sin lead).
alter table public.ofertas alter column lead_id drop not null;
notify pgrst, 'reload schema';
